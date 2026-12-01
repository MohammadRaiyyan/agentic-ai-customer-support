import { readdir, readFile } from 'node:fs/promises';
import path from 'node:path';
import { eq } from 'drizzle-orm';
import { db } from '../db';
import { chunks } from '../db/schema';
import { chunkText } from './chunk';
import { embed } from './embed';

/** OFFLINE half of RAG. Run with: pnpm rag:ingest  (re-run whenever the documents change) */
const dir = path.resolve('data/knowledge');

for (const file of (await readdir(dir)).filter((f) => f.endsWith('.md'))) {
  const pieces = chunkText(await readFile(path.join(dir, file), 'utf8'));
  const vectors = await embed(pieces, 'RETRIEVAL_DOCUMENT');

  await db.delete(chunks).where(eq(chunks.source, file));
  await db.insert(chunks).values(pieces.map((content, i) => ({ source: file, chunkIndex: i, content, embedding: vectors[i]! })));
  console.log(`${file}: ${pieces.length} chunks`);
}
