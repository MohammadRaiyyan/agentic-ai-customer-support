import { cosineDistance, sql } from "drizzle-orm";
import { embed } from "./embed";
import { chunks } from "../db/schema";
import { db } from "../db";

export async function retrieve(query: string, topK = 4) {
  const [queryVector] = await embed([query], "RETRIEVAL_QUERY");
  const distance = cosineDistance(chunks.embedding, queryVector!); /* pgvector's <=> operator */
  const rows = await db
    .select({
      source: chunks.source,
      content: chunks.content,
      similarity: sql<number>`1 - (${distance})`,
    })
    .from(chunks)
    .orderBy(distance)
    .limit(topK); /*  ordering by distance uses the HNSW index */
  return rows.filter((row) => Number(row.similarity) >= 0.5); /*  drop weak matches */
}
