import { cosineDistance, sql } from 'drizzle-orm';
import { db } from '../db';
import { chunks } from '../db/schema';
import { embed } from './embed';

export interface Passage {
  source: string;
  content: string;
  similarity: number;
}

/**
 * ONLINE half of RAG: embed the question, then ask Postgres for the nearest chunks.
 * cosineDistance is pgvector's `<=>` operator (0 = same direction), so similarity = 1 - distance.
 * Ordering by the distance itself lets Postgres use the HNSW index.
 */
export async function retrieve(query: string, topK = 4, minSimilarity = 0.5): Promise<Passage[]> {
  const [queryVector] = await embed([query], 'RETRIEVAL_QUERY');
  const distance = cosineDistance(chunks.embedding, queryVector!);

  const rows = await db
    .select({ source: chunks.source, content: chunks.content, similarity: sql<number>`1 - (${distance})` })
    .from(chunks)
    .orderBy(distance)
    .limit(topK);

  return rows.map((row) => ({ ...row, similarity: Number(row.similarity) })).filter((row) => row.similarity >= minSimilarity);
}
