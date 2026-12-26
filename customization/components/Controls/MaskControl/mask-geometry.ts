import type { BoundingRect, Point, Position } from "@pod/types/common";
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(value, max));

/** Keep mask geometry in the original, unwarped print-layer coordinates. */
export function normalizeMask(
  position: Position | undefined,
  rect: Pick<BoundingRect, "width" | "height">,
): Position {
  const width = clamp(position?.width ?? rect.width, Math.min(1, rect.width), rect.width);
  const height = clamp(position?.height ?? rect.height, Math.min(1, rect.height), rect.height);
  return {
    width,
    height,
    left: clamp(position?.left ?? 0, 0, rect.width - width),
    top: clamp(position?.top ?? 0, 0, rect.height - height),
  };
}

/** Total gesture delta, not per-event increments; clamp each edge independently. */
export function updateMaskGeometry(
  initial: Position,
  rect: Pick<BoundingRect, "width" | "height">,
  delta: Point,
  direction?: string,
): Position {
  const start = normalizeMask(initial, rect);
  if (!direction) {
    return {
      ...start,
      left: clamp(start.left + delta.x, 0, rect.width - start.width),
      top: clamp(start.top + delta.y, 0, rect.height - start.height),
    };
  }
  const right = start.left + start.width;
  const bottom = start.top + start.height;
  const minWidth = Math.min(20, start.width);
  const minHeight = Math.min(20, start.height);
  const left = direction.includes("l")
    ? clamp(start.left + delta.x, 0, right - minWidth)
    : start.left;
  const top = direction.includes("t")
    ? clamp(start.top + delta.y, 0, bottom - minHeight)
    : start.top;
  const nextRight = direction.includes("r")
    ? clamp(right + delta.x, left + minWidth, rect.width)
    : right;
  const nextBottom = direction.includes("b")
    ? clamp(bottom + delta.y, top + minHeight, rect.height)
    : bottom;
  return { left, top, width: nextRight - left, height: nextBottom - top };
}
