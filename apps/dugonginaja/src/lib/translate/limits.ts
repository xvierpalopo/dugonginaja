/** What one request for meanings may hold. The page packs its requests with the same numbers the server checks. */
export const MAX_LINES = 40;
export const MAX_LINE_CHARS = 4000;
export const MAX_TOTAL_CHARS = 12_000;

/** Lines in order, packed into requests the server accepts. A line that is too long on its own is cut. */
export function translateBatches(lines: readonly string[]): string[][] {
  const batches: string[][] = [];
  let chars = 0;
  for (const line of lines) {
    const text = line.slice(0, MAX_LINE_CHARS);
    const last = batches[batches.length - 1];
    if (last && last.length < MAX_LINES && chars + text.length <= MAX_TOTAL_CHARS) {
      last.push(text);
      chars += text.length;
    } else {
      batches.push([text]);
      chars = text.length;
    }
  }
  return batches;
}
