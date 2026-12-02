import { readdir, readFile } from "node:fs/promises";
import { chunkText } from "./chunk";
import path from "node:path";
import { embed } from "./embed";
import { db } from "../db";
import { chunks } from "../db/schema";
import { eq } from "drizzle-orm";

const dir = path.resolve("data/knowledge");

for (const file of (await readdir(dir)).filter((f) => f.endsWith(".md"))) {
  const pieces = chunkText(await readFile(path.join(dir, file), "utf-8"));
  const vectors = await embed(pieces, "RETRIEVAL_DOCUMENT");
  await db.delete(chunks).where(eq(chunks.source, file));
  await db.insert(chunks).values(
    pieces.map((content, i) => {
      return {
        source: file,
        chunkIndex: i,
        content,
        embedding: vectors![i]!,
      };
    }),
  );
}
