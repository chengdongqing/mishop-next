let graphemeSegmenter: Intl.Segmenter | undefined;
/**
 * Wrap using unconstrained actual measured glyph widths, not a CSS width that
 * already clamps the answer. Long unbroken tokens (including CJK and emoji)
 * are split at grapheme boundaries; never drop a word or existing newline.
 */
export function wrapMeasuredText(
  text: string,
  maxWidth: number,
  measure: (value: string) => number,
): string[] {
  const results: string[] = [];
  const cache = new Map<string, number>();
  const width = (value: string) => {
    const cached = cache.get(value);
    if (cached !== undefined) return cached;
    const result = measure(value);
    cache.set(value, result);
    return result;
  };
  const fits = (value: string) => width(value) <= maxWidth + 0.01;
  for (const paragraph of text.split("\n")) {
    let line = "";
    const tokens = paragraph.match(/\s+|\S+/gu) ?? [];
    for (const token of tokens) {
      if (/^\s+$/u.test(token)) {
        line += token;
        continue;
      }
      const candidate = line + token;
      if (fits(candidate)) {
        line = candidate;
        continue;
      }
      if (line.trimEnd()) results.push(line.trimEnd());
      line = "";
      if (fits(token)) {
        line = token;
        continue;
      }
      graphemeSegmenter ??=
        typeof Intl.Segmenter === "function"
          ? new Intl.Segmenter(undefined, { granularity: "grapheme" })
          : undefined;
      const graphemes = graphemeSegmenter
        ? Array.from(graphemeSegmenter.segment(token), (item) => item.segment)
        : Array.from(token);
      let offset = 0;
      // Binary search the longest fitting prefix. At least one grapheme must
      // advance; an oversized single grapheme is left for the font fitter.
      while (offset < graphemes.length) {
        const remaining = graphemes.length - offset;
        // First grow the probe exponentially. This avoids repeatedly measuring
        // enormous substrings when a very long token is in a tiny column.
        let best = 0,
          probe = 1;
        while (probe <= remaining && fits(graphemes.slice(offset, offset + probe).join(""))) {
          best = probe;
          if (probe === remaining) break;
          probe = Math.min(remaining, probe * 2);
        }
        let low = best + 1,
          high = Math.min(remaining, probe);
        while (low <= high) {
          const mid = (low + high) >>> 1;
          const fragment = graphemes.slice(offset, offset + mid).join("");
          if (fits(fragment)) {
            best = mid;
            low = mid + 1;
          } else high = mid - 1;
        }
        const length = Math.max(1, best);
        const fragment = graphemes.slice(offset, offset + length).join("");
        offset += length;
        if (offset === graphemes.length) line = fragment;
        else results.push(fragment);
      }
    }
    results.push(line.trimEnd());
  }
  return results;
}
