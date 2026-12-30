import type { CodeRange } from "./class-links";

/** Literal, case-insensitive search. Escaped regex preserves source offsets. */
export function findCodeRanges(value: string, query: string): CodeRange[] {
  if (!query) return [];
  const pattern = query.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return Array.from(value.matchAll(new RegExp(pattern, "gi")), (match) => ({
    from: match.index,
    to: match.index + match[0].length,
  }));
}
