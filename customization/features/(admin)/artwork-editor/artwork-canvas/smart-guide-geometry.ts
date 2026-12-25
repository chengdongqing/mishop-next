import type { BoundingRect, OriginX } from "@pod/types/common";

export interface AlignmentBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

export interface AlignmentGuide {
  axis: "x" | "y";
  position: number;
  start: number;
  end: number;
}

/**
 * Match the editor's unrotated selection box (including a text layer's
 * alignment-dependent origin), then calculate its rotated AABB.
 */
export function getAlignmentBounds(rect: BoundingRect, textAlign?: OriginX): AlignmentBounds {
  const { width, height, angle } = rect;
  const left =
    rect.left -
    (textAlign === "right"
      ? width
      : textAlign === "left"
        ? 0
        : rect.originX === "center" || textAlign === "center"
          ? width / 2
          : 0);
  const top = rect.top - (rect.originY === "center" || textAlign !== undefined ? height / 2 : 0);
  const pivotX =
    textAlign === "left" ? left : textAlign === "right" ? left + width : left + width / 2;
  const pivotY = top + height / 2;
  const radians = ((angle || 0) * Math.PI) / 180;
  const cos = Math.cos(radians);
  const sin = Math.sin(radians);
  const points = [
    [left, top],
    [left + width, top],
    [left, top + height],
    [left + width, top + height],
  ].map(([x, y]) => ({
    x: pivotX + (x - pivotX) * cos - (y - pivotY) * sin,
    y: pivotY + (x - pivotX) * sin + (y - pivotY) * cos,
  }));

  return {
    left: Math.min(...points.map((p) => p.x)),
    right: Math.max(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    bottom: Math.max(...points.map((p) => p.y)),
  };
}

function anchors(bounds: AlignmentBounds, axis: AlignmentGuide["axis"]) {
  const [start, end] = axis === "x" ? [bounds.left, bounds.right] : [bounds.top, bounds.bottom];
  return [start, (start + end) / 2, end];
}

/**
 * Compare model-space edges and centers; tolerance is a constant in screen
 * pixels. Every pointer move starts from the unsnapped position, so moving
 * beyond tolerance releases the snap instead of accumulating offset.
 */
export function snapAlignment(
  moving: AlignmentBounds,
  targets: AlignmentBounds[],
  zoom: number,
  thresholdPx = 5,
) {
  const tolerance = thresholdPx / zoom;
  const guides: AlignmentGuide[] = [];
  const delta = { x: 0, y: 0 };
  if (!Number.isFinite(tolerance) || tolerance <= 0) return { delta, guides };

  for (const axis of ["x", "y"] as const) {
    let match: { offset: number; position: number; target: AlignmentBounds } | undefined;
    for (const target of targets) {
      for (const to of anchors(target, axis)) {
        for (const from of anchors(moving, axis)) {
          const offset = to - from;
          if (
            Number.isFinite(offset) &&
            Math.abs(offset) <= tolerance &&
            (!match || Math.abs(offset) < Math.abs(match.offset))
          ) {
            match = { offset, position: to, target };
          }
        }
      }
    }
    if (!match) continue;
    delta[axis] = match.offset;
    const { position, target } = match;
    guides.push({
      axis,
      position,
      start: axis === "x" ? Math.min(moving.top, target.top) : Math.min(moving.left, target.left),
      end:
        axis === "x"
          ? Math.max(moving.bottom, target.bottom)
          : Math.max(moving.right, target.right),
    });
  }
  // Account for simultaneous snapping on the other axis when extending the guide.
  for (const guide of guides) {
    guide.start = Math.min(
      guide.start,
      guide.axis === "x" ? moving.top + delta.y : moving.left + delta.x,
    );
    guide.end = Math.max(
      guide.end,
      guide.axis === "x" ? moving.bottom + delta.y : moving.right + delta.x,
    );
  }
  return { delta, guides };
}
