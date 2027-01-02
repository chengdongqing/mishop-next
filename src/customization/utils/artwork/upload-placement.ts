import type { IArtworkLayerTools } from "../../types/artwork";
import type { BoundingRect, Point, Position } from "../../types/common";
import { calculateCosSinValues } from "../geometry";

export function calculateRelativePosition(A: Position, B: Position, angle: number): Point {
  // 计算两个矩形的中心点
  const centerA = {
    x: A.left + A.width / 2,
    y: A.top + A.height / 2,
  };
  const centerB = {
    x: B.left + B.width / 2,
    y: B.top + B.height / 2,
  };

  const deltaXPrime = centerB.x - centerA.x;
  const deltaYPrime = centerB.y - centerA.y;

  // 计算逆向旋转后的位置
  const { cosTheta, sinTheta } = calculateCosSinValues(angle);
  const deltaX = deltaXPrime * cosTheta + deltaYPrime * sinTheta;
  const deltaY = -deltaXPrime * sinTheta + deltaYPrime * cosTheta;

  return {
    x: deltaX - (B.width / 2 - A.width / 2),
    y: deltaY - (B.height / 2 - A.height / 2),
  };
}

/**
 * An uploaded photo has one editable placement, in its source frame. Shared
 * layers sample that placement in their own frame; world positions and frame
 * rotations must never be used as the shared crop coordinates.
 */
export function mapUploadPlacement(
  b: BoundingRect,
  a: BoundingRect &
    Pick<IArtworkLayerTools, "__left" | "__top" | "__width" | "__height" | "__angle">,
): BoundingRect | undefined {
  const { __width: w, __height: h, __left: x, __top: y } = a;
  if (
    w === undefined ||
    h === undefined ||
    x === undefined ||
    y === undefined ||
    ![w, h, x, y, a.width, a.height, b.width, b.height].every(Number.isFinite) ||
    Math.min(w, h, a.width, a.height, b.width, b.height) <= 0
  )
    return;
  const local = calculateRelativePosition(a, { left: x, top: y, width: w, height: h }, a.angle);
  // Preserve the image aspect ratio and relative cover zoom, including when
  // the destination uses a different frame aspect ratio.
  const scale = Math.max(b.width / w, b.height / h) / Math.max(a.width / w, a.height / h);
  const width = w * scale;
  const height = h * scale;
  return {
    left: b.width / 2 + (local.x + w / 2 - a.width / 2) * scale - width / 2,
    top: b.height / 2 + (local.y + h / 2 - a.height / 2) * scale - height / 2,
    width,
    height,
    angle: (a.__angle ?? a.angle) - a.angle,
  };
}

/** Convert frame-local placement back to a world-space editing rectangle. */
export function uploadRepositionToWorld(frame: BoundingRect, local: BoundingRect): BoundingRect {
  const { cosTheta, sinTheta } = calculateCosSinValues(frame.angle);
  const dx = local.left + local.width / 2 - frame.width / 2;
  const dy = local.top + local.height / 2 - frame.height / 2;
  return {
    left: frame.left + frame.width / 2 + dx * cosTheta - dy * sinTheta - local.width / 2,
    top: frame.top + frame.height / 2 + dx * sinTheta + dy * cosTheta - local.height / 2,
    width: local.width,
    height: local.height,
    angle: frame.angle + local.angle,
  };
}
