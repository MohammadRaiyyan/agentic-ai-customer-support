export function chunkText(text: string, maxChars = 700): string[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const chunks: string[] = [];
  let current: string[] = [];
  for (const paragraph of paragraphs) {
    if (
      current.length &&
      current.join("\n\n").length + paragraph.length > maxChars
    ) {
      chunks.push(current.join("\n\n"));
      current = [current.at(-1)!]; // overlap: carry the last paragraph into the next chunk
    }
    current.push(paragraph);
  }
  if (current.length) chunks.push(current.join("\n\n"));
  return chunks;
}
