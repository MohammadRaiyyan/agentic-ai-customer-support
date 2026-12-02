import { GoogleGenAI } from '@google/genai';
import { env } from './env';

/** One shared client. The model itself is stateless: every call sends everything it needs. */
export const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });

/**
 * MULTI-MODEL: one model per job, chosen by what the job needs.
 *   agent    - the main loop: tool calling and multi-step reasoning
 *   fast     - cheap, low-latency jobs: classification, routing, simple lookups
 *   fallback - used when the first choice is overloaded or rate-limited
 *   embedding- turns text into vectors for RAG (a different kind of model entirely)
 */
export const MODELS = {
  agent: env.GEMINI_MODEL,
  fast: env.GEMINI_FAST_MODEL,
  fallback: env.GEMINI_FALLBACK_MODEL,
  embedding: env.EMBEDDING_MODEL,
} as const;

export const MODEL = MODELS.agent;
export const EMBEDDING_MODEL = MODELS.embedding;
