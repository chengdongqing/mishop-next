import type { Point } from "./types.js";
import type { BaseLayer } from "./scene.js";
/** CSS/Canvas affine ordering (a,b,c,d,e,f), independent of DOMMatrix. */
export type AffineMatrix = readonly [number, number, number, number, number, number];
export function multiplyAffine(a: AffineMatrix, b: AffineMatrix): AffineMatrix {
  return [
    a[0] * b[0] + a[2] * b[1],
    a[1] * b[0] + a[3] * b[1],
    a[0] * b[2] + a[2] * b[3],
    a[1] * b[2] + a[3] * b[3],
    a[0] * b[4] + a[2] * b[5] + a[4],
    a[1] * b[4] + a[3] * b[5] + a[5],
  ];
}
export function applyAffine(m: AffineMatrix, p: Point): Point {
  return { x: m[0] * p.x + m[2] * p.y + m[4], y: m[1] * p.x + m[3] * p.y + m[5] };
}
export function inverseAffine(m: AffineMatrix): AffineMatrix {
  const det = m[0] * m[3] - m[1] * m[2];
  if (!Number.isFinite(det) || Math.abs(det) < 1e-12) throw Error("Singular affine transform");
  return [
    m[3] / det,
    -m[1] / det,
    -m[2] / det,
    m[0] / det,
    (m[2] * m[5] - m[3] * m[4]) / det,
    (m[1] * m[4] - m[0] * m[5]) / det,
  ];
}
export function layerAffine(layer: BaseLayer): AffineMatrix {
  const { x, y, width, height } = layer;
  const T = (x: number, y: number): AffineMatrix => [1, 0, 0, 1, x, y];
  if (layer.affine) return multiplyAffine(T(x, y), layer.affine);
  const anchor = layer.pivot ?? { x: width / 2, y: height / 2 },
    rad = (a: number) => (a * Math.PI) / 180,
    angle = rad(layer.rotation ?? 0),
    c = Math.cos(angle),
    s = Math.sin(angle);
  const skewX = Math.tan(rad(layer.skewX ?? 0)),
    skewY = Math.tan(rad(layer.skewY ?? 0));
  const parts: AffineMatrix[] = [
    T(x + anchor.x, y + anchor.y),
    [c, s, -s, c, 0, 0],
    [1, skewY, 0, 1, 0, 0],
    [1, 0, skewX, 1, 0, 0],
    [layer.scaleX ?? 1, 0, 0, layer.scaleY ?? 1, 0, 0],
    T(-anchor.x, -anchor.y),
  ];
  return parts.reduce(multiplyAffine);
}
