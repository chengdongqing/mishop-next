import type { BoundingRect } from "../../types/common";
import type { IArtworkLayerTools } from "../../types/artwork";

/** Existing saved format: anchor delta in artwork coordinates, angle relative
 * to the authored image, and the clipart's actual width/height. */
export function resolveClipartPlacement(
  frame: BoundingRect,
  placement?: Partial<BoundingRect>,
): BoundingRect {
  return {
    left: frame.left + (placement?.left ?? 0),
    top: frame.top + (placement?.top ?? 0),
    width: placement?.width ?? frame.width,
    height: placement?.height ?? frame.height,
    angle: frame.angle + (placement?.angle ?? 0),
    originX: frame.originX,
    originY: frame.originY,
  };
}

export function saveClipartPlacement(frame: BoundingRect, rect: BoundingRect): BoundingRect {
  return {
    left: rect.left - frame.left,
    top: rect.top - frame.top,
    width: rect.width,
    height: rect.height,
    angle: rect.angle - frame.angle,
  };
}

function centerOffset(rect: BoundingRect) {
  return {
    x: rect.originX === "center" ? 0 : rect.originX === "right" ? -rect.width / 2 : rect.width / 2,
    y:
      rect.originY === "center"
        ? 0
        : rect.originY === "bottom"
          ? -rect.height / 2
          : rect.height / 2,
  };
}

/** Move the clipart's relative center (not its unrotated top-left) into a
 * different authored frame. Width-based scaling preserves the clipart ratio. */
export function mapClipartPlacement(
  source: BoundingRect,
  target: BoundingRect,
  saved: BoundingRect,
): BoundingRect {
  const scale = target.width / source.width;
  const oldCenter = centerOffset(source);
  const oldImageCenter = centerOffset({ ...source, width: saved.width, height: saved.height });
  const dx = (saved.left + oldImageCenter.x - oldCenter.x) * scale;
  const dy = (saved.top + oldImageCenter.y - oldCenter.y) * scale;
  const theta = ((target.angle - source.angle) * Math.PI) / 180;
  const width = saved.width * scale;
  const height = saved.height * scale;
  const targetCenter = centerOffset(target);
  const newImageCenter = centerOffset({ ...target, width, height });
  return {
    width,
    height,
    left: targetCenter.x + dx * Math.cos(theta) - dy * Math.sin(theta) - newImageCenter.x,
    top: targetCenter.y + dx * Math.sin(theta) + dy * Math.cos(theta) - newImageCenter.y,
    angle: saved.angle,
  };
}

/** Rebase every saved category using the same mapping as shared previews. */
export function adjustClipartReposition(
  tools: IArtworkLayerTools,
  rect: BoundingRect | null,
  angleDiff: number | null = null,
) {
  if (!rect && !angleDiff) return;
  const target = rect ?? { ...tools, angle: tools.angle + (angleDiff ?? 0) };
  if (!(tools.width > 0 && target.width > 0)) return;
  const transform = (saved: BoundingRect) =>
    Object.assign(saved, mapClipartPlacement(tools, target, saved));
  if (tools.clipart_reposition) transform(tools.clipart_reposition);
  for (const saved of Object.values(tools.grouped_reposition ?? {})) transform(saved);
}
