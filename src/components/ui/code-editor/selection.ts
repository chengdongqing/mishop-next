type Direction = "forward" | "backward" | "none";
/** Both movement and extension target actual content bounds (blank lines use physical bounds). */
export function navigateCodeLine(
  value: string,
  start: number,
  end: number,
  direction: Direction,
  side: "left" | "right",
  extend: boolean,
) {
  const anchor = direction === "backward" ? end : start;
  const focus = direction === "backward" ? start : end;
  const lineStart = focus === 0 ? 0 : value.lastIndexOf("\n", focus - 1) + 1;
  const next = value.indexOf("\n", focus);
  const lineEnd = next < 0 ? value.length : next;
  const line = value.slice(lineStart, lineEnd);
  const first = line.search(/\S/);
  const last = line.trimEnd().length;
  const target =
    first < 0
      ? side === "left"
        ? lineStart
        : lineEnd
      : side === "left"
        ? lineStart + first
        : lineStart + last;
  if (!extend) return { start: target, end: target, direction: "none" as const };
  return {
    start: Math.min(anchor, target),
    end: Math.max(anchor, target),
    direction:
      target < anchor
        ? ("backward" as const)
        : target > anchor
          ? ("forward" as const)
          : ("none" as const),
  };
}
