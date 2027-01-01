import type { Shadow, Lighting } from "./scene.js";
const clamp = (n: number, a: number, b: number) => Math.max(a, Math.min(b, n));
/** Parent-space drop shadow, shared by native Canvas and vector output. */
export function resolveShadow(shadow: Shadow, lighting?: Lighting) {
  const angle = ((shadow.angle ?? lighting?.angle ?? 315) * Math.PI) / 180;
  const elevation = (clamp(lighting?.elevation ?? 45, 0, 90) * Math.PI) / 180;
  const distance =
    (shadow.distance ?? 0) *
    Math.min(3, Math.cos(elevation) / Math.max(0.001, Math.sin(elevation)));
  return {
    dx: shadow.offsetX ?? -Math.cos(angle) * distance,
    dy: shadow.offsetY ?? -Math.sin(angle) * distance,
    blur: Math.max(0, shadow.blur),
    opacity: clamp(shadow.opacity ?? (lighting?.intensity ?? 100) / 100, 0, 1),
  };
}
