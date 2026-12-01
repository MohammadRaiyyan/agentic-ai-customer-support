import { ai, EMBEDDING_MODEL } from '../gemini';

export const EMBEDDING_DIMENSIONS = 768; // must match vector(768) in db/schema.ts

/**
 * An embedding turns text into a point in space where similar meanings sit close together.
 * Documents and queries are embedded with different task types because a question
 * and its answer are phrased differently.
 */
export async function embed(texts: string[], taskType: 'RETRIEVAL_DOCUMENT' | 'RETRIEVAL_QUERY'): Promise<number[][]> {
  const response = await ai.models.embedContent({
    model: EMBEDDING_MODEL,
    contents: texts,
    config: { taskType, outputDimensionality: EMBEDDING_DIMENSIONS },
  });
  const vectors = (response.embeddings ?? []).map((e) => e.values ?? []);
  if (vectors.length !== texts.length) throw new Error('Embedding API returned an unexpected number of vectors.');
  return vectors;
}
