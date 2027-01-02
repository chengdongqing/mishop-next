export interface CropRect {
  x: number;
  y: number;
  width: number;
  height: number;
}
export interface CropSize {
  width: number;
  height: number;
}
export interface CropPoint {
  x: number;
  y: number;
}
export type CropHandle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";
const clamp = (value: number, min: number, max: number) => Math.max(min, Math.min(max, value));
export const validAspect = (aspect?: number) =>
  aspect && Number.isFinite(aspect) && aspect > 0 ? aspect : undefined;
export function initialCrop(size: CropSize, aspect?: number): CropRect {
  const a = validAspect(aspect);
  const width = a ? Math.min(size.width * 0.9, size.height * a) : size.width * 0.9;
  const height = a ? width / a : size.height * 0.9;
  return { x: (size.width - width) / 2, y: (size.height - height) / 2, width, height };
}
export function moveCrop(rect: CropRect, delta: CropPoint, size: CropSize): CropRect {
  return {
    ...rect,
    x: clamp(rect.x + delta.x, 0, Math.max(0, size.width - rect.width)),
    y: clamp(rect.y + delta.y, 0, Math.max(0, size.height - rect.height)),
  };
}
type Direction = -1 | 1;
const opposite = (direction: Direction): Direction => (direction === 1 ? -1 : 1);
const capacity = (anchor: number, extent: number, direction: Direction) =>
  Math.max(0, direction === -1 ? anchor : extent - anchor);
const sign = (delta: number, initial: Direction): Direction =>
  delta < 0 ? -1 : delta > 0 ? 1 : initial;

/** If a fixed anchor lies against the image boundary, a flip into that edge
 * cannot form a valid minimum-sized rectangle. Stay on a feasible side instead;
 * the pointer can still cross back immediately without accumulating a dead zone. */
function fitDirection(
  delta: number,
  initial: Direction,
  anchor: number,
  extent: number,
  minimum: number,
): Direction {
  const preferred = sign(delta, initial);
  const other = opposite(preferred);
  const available = capacity(anchor, extent, preferred);
  const alternative = capacity(anchor, extent, other);
  if (available >= minimum - 1e-7) return preferred;
  if (alternative >= minimum - 1e-7) return other;
  // New selections can begin where neither side fits an oversized minimum.
  // Respect the image boundary and use the larger available extent.
  return available >= alternative ? preferred : other;
}
const fromAnchor = (anchor: number, length: number, direction: Direction) =>
  direction === -1 ? anchor - length : anchor;
const handleFor = (x?: Direction, y?: Direction): CropHandle =>
  `${y === undefined ? "" : y === -1 ? "n" : "s"}${x === undefined ? "" : x === -1 ? "w" : "e"}` as CropHandle;
const safeMin = (minimum: number, dimension: number) =>
  Math.min(dimension, Number.isFinite(minimum) ? Math.max(1, minimum) : 1);

/** The original opposite anchor remains fixed throughout a gesture, including
 * repeated crossings. Resolve the signed drag vector into its current quadrant;
 * do not rebase to the visually clamped min-sized rectangle, which would make
 * crossing the anchor impossible. Source-space math is DPI independent. */
export function resizeCropWithHandle(
  rect: CropRect,
  delta: CropPoint,
  handle: CropHandle,
  size: CropSize,
  aspect?: number,
  minHeight = 1,
  minWidth = 1,
): { rect: CropRect; handle: CropHandle } {
  const a = validAspect(aspect);
  const horizontal = handle.includes("w") || handle.includes("e");
  const vertical = handle.includes("n") || handle.includes("s");
  const initialX: Direction = handle.includes("w") ? -1 : 1;
  const initialY: Direction = handle.includes("n") ? -1 : 1;
  const ax = initialX === -1 ? rect.x + rect.width : rect.x;
  const ay = initialY === -1 ? rect.y + rect.height : rect.y;
  const dx = initialX * rect.width + delta.x;
  const dy = initialY * rect.height + delta.y;
  const minimumWidth = safeMin(minWidth, size.width);
  const minimumHeight = safeMin(minHeight, size.height);

  if (a && horizontal && vertical) {
    const minW = Math.min(Math.max(minimumWidth, minimumHeight * a), size.width, size.height * a);
    const sx = fitDirection(dx, initialX, ax, size.width, minW);
    const sy = fitDirection(dy, initialY, ay, size.height, minW / a);
    const maxW = Math.min(capacity(ax, size.width, sx), capacity(ay, size.height, sy) * a);
    // Project the positive component of the drag onto the aspect vector. If
    // the preferred direction is physically blocked, keep its magnitude zero
    // instead of expanding away from the pointer on the opposite side.
    const wantedW = Math.max(0, dx * sx);
    const wantedH = Math.max(0, dy * sy);
    const w = clamp(((wantedW * a + wantedH) / (a * a + 1)) * a, Math.min(minW, maxW), maxW);
    const h = w / a;
    return {
      rect: { x: fromAnchor(ax, w, sx), y: fromAnchor(ay, h, sy), width: w, height: h },
      handle: handleFor(sx, sy),
    };
  }

  // Fixed-aspect edge resizing is not shown in the regular control, but keep
  // the same invariant if an edge gesture is supplied by another consumer.
  if (a && horizontal) {
    const cy = rect.y + rect.height / 2;
    const crossCapacity = 2 * Math.min(cy, size.height - cy) * a;
    const minW = Math.min(Math.max(minimumWidth, minimumHeight * a), size.width, crossCapacity);
    const sx = fitDirection(dx, initialX, ax, size.width, minW);
    const maxW = Math.min(capacity(ax, size.width, sx), crossCapacity);
    const w = clamp(Math.max(0, dx * sx), Math.min(minW, maxW), maxW);
    return {
      rect: { x: fromAnchor(ax, w, sx), y: cy - w / a / 2, width: w, height: w / a },
      handle: handleFor(sx),
    };
  }
  if (a && vertical) {
    const cx = rect.x + rect.width / 2;
    const crossCapacity = (2 * Math.min(cx, size.width - cx)) / a;
    const minH = Math.min(Math.max(minimumHeight, minimumWidth / a), size.height, crossCapacity);
    const sy = fitDirection(dy, initialY, ay, size.height, minH);
    const maxH = Math.min(capacity(ay, size.height, sy), crossCapacity);
    const h = clamp(Math.max(0, dy * sy), Math.min(minH, maxH), maxH);
    return {
      rect: { x: cx - (h * a) / 2, y: fromAnchor(ay, h, sy), width: h * a, height: h },
      handle: handleFor(undefined, sy),
    };
  }

  let { x, y, width, height } = rect;
  let sx: Direction | undefined;
  let sy: Direction | undefined;
  if (horizontal) {
    sx = fitDirection(dx, initialX, ax, size.width, minimumWidth);
    const maxW = capacity(ax, size.width, sx);
    width = clamp(Math.max(0, dx * sx), Math.min(minimumWidth, maxW), maxW);
    x = fromAnchor(ax, width, sx);
  }
  if (vertical) {
    sy = fitDirection(dy, initialY, ay, size.height, minimumHeight);
    const maxH = capacity(ay, size.height, sy);
    height = clamp(Math.max(0, dy * sy), Math.min(minimumHeight, maxH), maxH);
    y = fromAnchor(ay, height, sy);
  }
  return { rect: { x, y, width, height }, handle: handleFor(sx, sy) };
}
export function resizeCrop(
  rect: CropRect,
  delta: CropPoint,
  handle: CropHandle,
  size: CropSize,
  aspect?: number,
  minHeight = 1,
  minWidth = 1,
): CropRect {
  return resizeCropWithHandle(rect, delta, handle, size, aspect, minHeight, minWidth).rect;
}
export function createCrop(
  anchor: CropPoint,
  point: CropPoint,
  size: CropSize,
  aspect?: number,
  minHeight = 1,
  minWidth = 1,
): CropRect {
  const x = clamp(anchor.x, 0, size.width),
    y = clamp(anchor.y, 0, size.height);
  const handle = `${point.y < y ? "n" : "s"}${point.x < x ? "w" : "e"}` as CropHandle;
  return resizeCrop(
    { x, y, width: 0, height: 0 },
    { x: point.x - x, y: point.y - y },
    handle,
    size,
    aspect,
    minHeight,
    minWidth,
  );
}
export function resizeCentered(
  rect: CropRect,
  delta: number,
  size: CropSize,
  aspect?: number,
  minHeight = 1,
  minWidth = 1,
): CropRect {
  const a = validAspect(aspect) ?? rect.width / Math.max(1, rect.height);
  const cx = rect.x + rect.width / 2,
    cy = rect.y + rect.height / 2;
  const maxW = Math.min(
    size.width,
    size.height * a,
    2 * Math.min(cx, size.width - cx),
    2 * Math.min(cy, size.height - cy) * a,
  );
  const width = clamp(rect.width + delta, Math.min(maxW, Math.max(minWidth, minHeight * a)), maxW),
    height = width / a;
  return { x: cx - width / 2, y: cy - height / 2, width, height };
}
export function handles(
  rect: CropRect,
  cornersOnly = true,
): { handle: CropHandle; point: CropPoint }[] {
  const { x, y, width: w, height: h } = rect;
  const points: { handle: CropHandle; point: CropPoint }[] = [
    { handle: "nw", point: { x, y } },
    { handle: "ne", point: { x: x + w, y } },
    { handle: "se", point: { x: x + w, y: y + h } },
    { handle: "sw", point: { x, y: y + h } },
  ];
  if (!cornersOnly)
    points.push(
      { handle: "n", point: { x: x + w / 2, y } },
      { handle: "e", point: { x: x + w, y: y + h / 2 } },
      { handle: "s", point: { x: x + w / 2, y: y + h } },
      { handle: "w", point: { x, y: y + h / 2 } },
    );
  return points;
}
