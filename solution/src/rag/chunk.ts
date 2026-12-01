/**
 * Split a document into overlapping chunks.
 * Too big: the embedding becomes a blurry average of many topics.
 * Too small: a chunk loses the context needed to make sense on its own.
 * Overlap keeps a sentence that straddles a boundary findable from both sides.
 */
export function chunkText(text: string, maxChars = 700): string[] {
  const paragraphs = text
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current: string[] = [];
  for (const paragraph of paragraphs) {
    const size = current.join('\n\n').length + paragraph.length;
    if (current.length && size > maxChars) {
      chunks.push(current.join('\n\n'));
      current = [current[current.length - 1]!]; // overlap: carry the last paragraph forward
    }
    current.push(paragraph);
  }
  if (current.length) chunks.push(current.join('\n\n'));
  return chunks;
}
