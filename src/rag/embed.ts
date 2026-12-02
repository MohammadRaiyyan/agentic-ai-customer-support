import { env } from "../env";
import { ai } from "../gemini";

export async function embed(
  texts: string[],
  taskType: "RETRIEVAL_DOCUMENT" | "RETRIEVAL_QUERY",
) {
  const response = await ai.models.embedContent({
    model: env.EMBEDDING_MODEL,
    contents: texts,
    config: { taskType, outputDimensionality: 768 },
  });
  return response.embeddings!.map((e) => e.values!);
}
