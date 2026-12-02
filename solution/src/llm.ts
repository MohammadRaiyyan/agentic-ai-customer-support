import { ApiError, type Content, type FunctionCall, type GenerateContentConfig, type Part } from '@google/genai';
import { ai } from './gemini';

/**
 * ONE DOOR TO THE MODEL. Every model call in the app goes through generate(), so
 * streaming, retries, timeouts and model fallback are written once.
 */

export interface LlmRequest {
  contents: Content[] | string;
  config?: GenerateContentConfig;
  /** Tried in order. The first that answers wins; the rest are fallbacks. */
  models: string[];
  /** Give a callback to stream: it receives each piece of text as the model writes it. */
  onText?: (delta: string) => void;
}

export interface LlmResult {
  /** The model's turn, exactly as it must go back into history. */
  content: Content | undefined;
  text: string;
  functionCalls: FunctionCall[];
  model: string;
  totalTokens?: number;
}

const ATTEMPTS_PER_MODEL = 3;
const TIMEOUT_MS = 60_000;

export async function generate(request: LlmRequest): Promise<LlmResult> {
  let lastError: unknown;

  for (const model of request.models) {
    for (let attempt = 1; attempt <= ATTEMPTS_PER_MODEL; attempt++) {
      let emitted = false;
      try {
        return await callOnce(model, request, () => (emitted = true));
      } catch (err) {
        lastError = err;
        // Once text has reached the user, a retry would repeat it. Fail instead.
        if (emitted) throw err;
        if (isModelUnavailable(err)) break; // retrying the same model is pointless: go to the next one
        if (!isRetryable(err)) throw err;
        if (attempt < ATTEMPTS_PER_MODEL) await sleep(backoffMs(attempt));
      }
    }
    console.warn(`[llm] ${model} kept failing, trying the next model`);
  }
  throw lastError;
}

async function callOnce(model: string, request: LlmRequest, onFirstText: () => void): Promise<LlmResult> {
  const params = {
    model,
    contents: request.contents,
    config: { ...request.config, abortSignal: AbortSignal.timeout(TIMEOUT_MS) },
  };

  // Not streaming: one request, one complete response.
  if (!request.onText) {
    const response = await ai.models.generateContent(params);
    const content = response.candidates?.[0]?.content;
    return toResult(model, content?.parts ?? [], response.usageMetadata?.totalTokenCount);
  }

  // Streaming: the same response arrives in chunks. Forward text as it comes,
  // and rebuild the complete turn so the history is identical to the non-streaming case.
  const parts: Part[] = [];
  let totalTokens: number | undefined;
  for await (const chunk of await ai.models.generateContentStream(params)) {
    for (const part of chunk.candidates?.[0]?.content?.parts ?? []) {
      const last = parts.at(-1);
      if (last && isMergeable(last) && isMergeable(part)) last.text = (last.text ?? '') + part.text;
      else parts.push({ ...part }); // function calls and signed parts are kept whole
      if (isUserText(part) && part.text) {
        onFirstText();
        request.onText(part.text);
      }
    }
    totalTokens = chunk.usageMetadata?.totalTokenCount ?? totalTokens; // final chunk carries the totals
  }
  return toResult(model, parts, totalTokens);
}

function toResult(model: string, parts: Part[], totalTokens: number | undefined): LlmResult {
  return {
    content: parts.length ? { role: 'model', parts } : undefined,
    text: parts.filter(isUserText).map((part) => part.text).join(''),
    functionCalls: parts.flatMap((part) => (part.functionCall ? [part.functionCall] : [])),
    model,
    totalTokens,
  };
}

/** Text meant for the user: not one of the model's private thoughts. */
const isUserText = (part: Part) => typeof part.text === 'string' && !part.thought;
/** Safe to glue to its neighbour. A part with a thought signature must go back to Gemini untouched. */
const isMergeable = (part: Part) => isUserText(part) && !part.thoughtSignature;

/** Rate limits, overload and timeouts pass. A bad request (400) or bad key (401/403) never will. */
function isRetryable(err: unknown): boolean {
  if (err instanceof ApiError) return err.status === 429 || err.status >= 500;
  return err instanceof Error && (err.name === 'TimeoutError' || err.name === 'AbortError');
}

/** The model name is unknown or retired (404). Another model can still answer. */
const isModelUnavailable = (err: unknown) => err instanceof ApiError && err.status === 404;

/** Exponential backoff with jitter: about 0.5s, 1s, 2s. Jitter stops many clients retrying in step. */
const backoffMs = (attempt: number) => 500 * 2 ** (attempt - 1) * (0.5 + Math.random());
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
