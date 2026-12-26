import type { BoundingRect, Point } from "@pod/types/common";
import {
  inverseMockupHomography,
  mockupHomography,
  projectMockupPoint,
  type Matrix3,
  type NativeMockupPerspective,
} from "@/modules/customization/native-mockup-perspective";

/** Invert canvas translation, zoom, rotation around layer center and optional projective warp. */
export function createLayerPointerMapper(
  rect: BoundingRect,
  zoom: number,
  origin: Point,
  perspective?: NativeMockupPerspective,
) {
  const angle = (-rect.angle * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const cx = rect.width / 2,
    cy = rect.height / 2;
  let inverse: Matrix3 | undefined;
  if (perspective) {
    try {
      inverse = inverseMockupHomography(mockupHomography(rect.width, rect.height, perspective));
    } catch {
      // A degenerate quad must not crash pointer interaction or corrupt the mask.
    }
  }
  return (point: Point): Point => {
    const x = (point.x - origin.x) / zoom - rect.left - cx;
    const y = (point.y - origin.y) / zoom - rect.top - cy;
    const local = { x: x * cos - y * sin + cx, y: x * sin + y * cos + cy };
    if (inverse) {
      try {
        return projectMockupPoint(inverse, local);
      } catch {
        // A pointer can move outside a valid quad across its projective horizon.
      }
    }
    return local;
  };
}
