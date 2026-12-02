import type { Content, FunctionCall, Part } from '@google/genai';
import { z } from 'zod';
import { MODELS } from '../gemini';
import { generate } from '../llm';
import { toDeclaration, type Tool, type ToolContext } from './tool';

/**
 * THE HARNESS: everything around the model that turns "text in, text out" into an agent.
 *
 *   while (true) {
 *     reply = model(history, tools)        // the model only ever PROPOSES
 *     if (reply has no tool calls) break   // plain text = it thinks it is done
 *     results = run the tools              // your code DISPOSES: validate, execute, catch errors
 *     history += reply + results           // feed observations back, go again
 *   }
 */

export type StopReason = 'final_answer' | 'max_steps' | 'awaiting_approval';

export type TraceEvent =
  | { kind: 'model_call'; step: number; model: string; totalTokens?: number }
  | { kind: 'tool_call'; step: number; name: string; args: unknown }
  | { kind: 'tool_result'; step: number; name: string; response: unknown }
  | { kind: 'approval_requested'; step: number; name: string; args: unknown }
  | { kind: 'final'; step: number; stopReason: StopReason; text: string };

export interface RunOptions {
  /** Conversation so far, ending with the new user message (or with tool results when resuming). */
  history: Content[];
  systemInstruction: string;
  tools: Tool[];
  ctx: ToolContext;
  /** Budget guardrail: a confused model must not loop (and bill you) forever. */
  maxSteps?: number;
  onEvent?: (event: TraceEvent) => void | Promise<void>;
  /** Models to use, in order of preference. Defaults to the agent model, then the fallback. */
  models?: string[];
  /** Streaming: receives the reply text piece by piece while the model writes it. */
  onText?: (delta: string) => void;
}

/** A tool call the harness refused to run on its own. */
export interface PendingApproval {
  call: FunctionCall;
  /** Results of the other tools the model asked for in the same turn. */
  completedParts: Part[];
}

export interface RunResult {
  text: string;
  /** Everything this run appended (model turns + tool results). Persist these. */
  newMessages: Content[];
  steps: number;
  stopReason: StopReason;
  pending?: PendingApproval;
}

export async function runAgentLoop(opts: RunOptions): Promise<RunResult> {
  const { tools, ctx, maxSteps = 8 } = opts;
  const emit = async (event: TraceEvent) => void (await opts.onEvent?.(event));
  const history = [...opts.history];
  const newMessages: Content[] = [];
  const append = (content: Content) => {
    history.push(content);
    newMessages.push(content);
  };
  const finish = async (step: number, stopReason: StopReason, text: string): Promise<RunResult> => {
    await emit({ kind: 'final', step, stopReason, text });
    return { text, newMessages, steps: step, stopReason };
  };

  for (let step = 1; step <= maxSteps; step++) {
    // 1. THINK: send the full history plus the tool menu. The model is stateless.
    const response = await generate({
      contents: history,
      models: opts.models ?? [MODELS.agent, MODELS.fallback],
      onText: opts.onText,
      config: {
        systemInstruction: opts.systemInstruction,
        tools: tools.length ? [{ functionDeclarations: tools.map(toDeclaration) }] : undefined,
      },
    });
    await emit({ kind: 'model_call', step, model: response.model, totalTokens: response.totalTokens });

    // Keep the model's turn exactly as returned. Its parts can carry thought signatures
    // that Gemini needs to see again on the next request.
    if (!response.content) {
      const text = 'Sorry, I could not produce an answer for that.';
      opts.onText?.(text);
      append({ role: 'model', parts: [{ text }] });
      return finish(step, 'final_answer', text);
    }
    append(response.content);

    // 2. DECIDE: no tool calls means the model considers the task finished.
    const calls = response.functionCalls;
    if (calls.length === 0) return finish(step, 'final_answer', response.text);

    // 3. ACT: run each requested tool, unless it needs a human first.
    const completedParts: Part[] = [];
    let pendingCall: FunctionCall | undefined;
    for (const call of calls) {
      const risky = await needsApproval(call, tools, ctx);
      if (risky && !pendingCall) {
        pendingCall = call;
        await emit({ kind: 'approval_requested', step, name: call.name ?? '', args: call.args });
        continue;
      }
      await emit({ kind: 'tool_call', step, name: call.name ?? '', args: call.args });
      const result = risky
        ? { error: 'Another action is already waiting for approval. Try again after it is decided.' }
        : await executeToolCall(call, tools, ctx);
      await emit({ kind: 'tool_result', step, name: call.name ?? '', response: result });
      completedParts.push(toResponsePart(call, result));
    }

    // PAUSE: stop here. The caller stores `pending`; a human decision resumes the run later.
    if (pendingCall) {
      return { text: '', newMessages, steps: step, stopReason: 'awaiting_approval', pending: { call: pendingCall, completedParts } };
    }

    // 4. OBSERVE: tool results go back as a "user" turn, then loop.
    append({ role: 'user', parts: completedParts });
  }

  const text = 'I could not finish this within my step limit. A human teammate will follow up.';
  opts.onText?.(text);
  append({ role: 'model', parts: [{ text }] });
  return finish(maxSteps, 'max_steps', text);
}

/** Wrap a tool result in the shape Gemini expects, linked to the call by id. */
export function toResponsePart(call: FunctionCall, response: Record<string, unknown>): Part {
  return { functionResponse: { id: call.id, name: call.name, response } };
}

/**
 * Never throws. Failures are returned to the model as data so it can correct itself
 * (fix an argument, try another tool, or explain the problem to the user).
 */
export async function executeToolCall(call: FunctionCall, tools: Tool[], ctx: ToolContext): Promise<Record<string, unknown>> {
  const tool = tools.find((t) => t.name === call.name);
  if (!tool) return { error: `Unknown tool "${call.name}".` };

  // The model's arguments are untrusted input, like a request body.
  const parsed = tool.schema.safeParse(call.args ?? {});
  if (!parsed.success) return { error: `Invalid arguments: ${z.prettifyError(parsed.error)}` };

  try {
    return { output: capSize(await tool.execute(parsed.data, ctx)) };
  } catch (err) {
    return { error: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Token budget: a tool result is re-sent to the model on every later step, so one
 * huge result is paid for many times. Cap it and tell the model it was cut.
 */
const MAX_TOOL_OUTPUT_CHARS = 6000;
function capSize(output: unknown): unknown {
  const json = JSON.stringify(output) ?? '';
  if (json.length <= MAX_TOOL_OUTPUT_CHARS) return output;
  return { truncated: true, note: 'Result was too large and was cut. Ask a narrower question.', preview: json.slice(0, MAX_TOOL_OUTPUT_CHARS) };
}

async function needsApproval(call: FunctionCall, tools: Tool[], ctx: ToolContext): Promise<boolean> {
  const tool = tools.find((t) => t.name === call.name);
  if (!tool?.needsApproval) return false;
  const parsed = tool.schema.safeParse(call.args ?? {});
  return parsed.success ? tool.needsApproval(parsed.data, ctx) : false; // invalid args fail in executeToolCall instead
}
