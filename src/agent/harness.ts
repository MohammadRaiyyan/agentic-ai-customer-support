import { Content, FunctionCall, Part } from "@google/genai";
import { ai, MODEL } from "../gemini";
import { toDeclaration, Tool, ToolContext } from "./tool";
import z from "zod";

interface RunOptions {
  history: Content[];
  systemInstruction: string;
  tools: Tool[];
  ctx: ToolContext;
  maxStep?: number;
}
export async function runAgentLoop({
  history,
  systemInstruction,
  tools,
  ctx,
  maxStep = 8,
}: RunOptions) {
  for (let step = 0; step <= maxStep; step++) {
    // 1 Think: The full History and Tool menu everytime
    const response = await ai.models.generateContent({
      model: MODEL,
      contents: history,
      config: {
        systemInstruction,
        tools: [{ functionDeclarations: tools.map(toDeclaration) }],
      },
    });
    history.push(response.candidates![0]!.content!);
    // 2 Decide: No Tool calls means the job is done
    const calls = response.functionCalls ?? [];
    if (calls.length === 0)
      return { text: response.text ?? "", stopReason: "final_answer" };
    // 3 Act: Run every Tool it asked for and 4 Observe: Results go back to history
    const parts: Part[] = [];
    for (let call of calls)
      parts.push(toResponsePart(call, await executeToolCall(call, tools, ctx)));
    history.push({ role: "user", parts });
  }
  return {
    text: "Max try limit reached",
    stopReason: "max_steps",
  };
}

function toResponsePart(call: FunctionCall,response: Record<string,unknown>):Part {
  return {
    functionResponse: {
      id: call.id,
      name: call.name,
      response
    }
  }
}

async function executeToolCall(
  call: FunctionCall,
  tools: Tool[],
  ctx: ToolContext,
) {

  const tool = tools.find((t) => t.name === call.name);
  if (!tool) return { error: `Unknown tool "${call.name}"` };
  console.log(`Calling tool "${tool.name}" for arg "${JSON.stringify(call.args)}"`)
  const parsed = tool.schema.safeParse(call.args ?? {});
  if (!parsed.success) return { error: z.prettifyError(parsed.error) };
  try {
    return {
      output: await tool.execute(parsed.data, ctx),
    };
  } catch (error) {
    return {
      error: String(error),
    };
  }
}
