import { GoogleGenAI } from '@google/genai';
import { env } from './env';

/** One shared client. The model itself is stateless: every call sends everything it needs. */
export const ai = new GoogleGenAI({ apiKey: env.GEMINI_API_KEY });
export const MODEL = env.GEMINI_MODEL;
export const EMBEDDING_MODEL = env.EMBEDDING_MODEL;
