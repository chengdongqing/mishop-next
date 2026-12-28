/** Keep endpoint labels only when there is room between them; retain all data points. */
export function chartTickIndices(length: number, width: number, minSpace = 64) {
  if (!length) return new Set<number>();
  const slots = Math.max(1, Math.floor(width / minSpace));
  if (length <= slots) return new Set(Array.from({ length }, (_, i) => i));
  if (slots === 1) return new Set([0]);
  return new Set(
    Array.from({ length: slots }, (_, i) => Math.round((i * (length - 1)) / (slots - 1))),
  );
}
