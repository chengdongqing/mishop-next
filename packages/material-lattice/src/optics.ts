import type { PbrSurface } from "./model.js";
export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const srgbToLinear = (x: number) =>
  x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
export const linearToSrgb = (x: number) =>
  x <= 0.0031308 ? 12.92 * x : 1.055 * x ** (1 / 2.4) - 0.055;
export function dielectricF0(ior: number) {
  return ((ior - 1) / (ior + 1)) ** 2;
}
export function fresnelSchlick(cosine: number, f0: number) {
  return f0 + (1 - f0) * (1 - clamp01(cosine)) ** 5;
}
export type Vec3 = readonly [number, number, number];
const dot = (a: Vec3, b: Vec3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const unit = (x: Vec3): Vec3 => {
  const l = Math.hypot(...x) || 1;
  return [x[0] / l, x[1] / l, x[2] / l];
};
export function hexRgb(hex: string): Vec3 {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255) as unknown as Vec3;
}
export function surfacePattern(
  pattern: PbrSurface["pattern"],
  x: number,
  y: number,
  scale: number,
  angle: number,
) {
  const a = (angle * Math.PI) / 180,
    k = scale / 100,
    c = Math.cos(a),
    s = Math.sin(a);
  const u = (x * c + y * s) * k,
    v = (-x * s + y * c) * k;
  const wave = Math.sin(u * 13 + Math.sin(v * 5) * 2),
    fine = Math.sin(u * 78 + v * 49) * Math.sin(v * 89 - u * 53);
  if (pattern === "stone")
    return clamp01(0.54 + wave * 0.22 + fine * 0.18 + Math.sin(u * 39 - v * 27) * 0.08);
  if (pattern === "wood")
    return clamp01(0.54 + 0.37 * Math.sin(u * 2 + v * 29 + 2.5 * Math.sin(u * 4)) + 0.07 * fine);
  if (pattern === "leather")
    return clamp01(
      0.55 + 0.28 * Math.sin(u * 58 + Math.sin(v * 23)) * Math.cos(v * 61) + fine * 0.12,
    );
  if (pattern === "paper") return clamp01(0.65 + fine * 0.23);
  if (pattern === "fabric") return clamp01(0.55 + 0.35 * Math.sin(u * 88) * Math.sin(v * 88));
  return 0.5;
}
/** Shared direct-light GGX/Schlick microfacet evaluator. The calling renderer
 * supplies normals, view and light. Surface transmission is a thin surface
 * approximation; true refraction and environment radiance belong to scene rendering. */
export function shadePbr(
  base: Vec3,
  normal: Vec3,
  light: Vec3,
  view: Vec3,
  metal: number,
  rough: number,
  surface: PbrSurface,
  power: number,
  ambient = 0.38,
): Vec3 {
  const n = unit(normal),
    l = unit(light),
    v = unit(view),
    h = unit([l[0] + v[0], l[1] + v[1], l[2] + v[2]]);
  const nl = Math.max(0, dot(n, l)),
    nv = Math.max(0.001, dot(n, v)),
    nh = Math.max(0, dot(n, h)),
    vh = Math.max(0, dot(v, h));
  const m = clamp01(metal),
    r = Math.max(0.045, clamp01(rough)),
    a = r * r,
    a2 = a * a;
  const anis = surface.anisotropy / 100,
    ax = Math.max(0.001, a * (1 + anis * 0.65)),
    ay = Math.max(0.001, a * (1 - anis * 0.65));
  const distribution =
    anis > 0
      ? 1 /
        (Math.PI * ax * ay * (h[0] ** 2 / ax ** 2 + h[1] ** 2 / ay ** 2 + nh * nh) ** 2 + 0.00001)
      : a2 / (Math.PI * (nh * nh * (a2 - 1) + 1) ** 2 + 0.00001);
  const k = (r + 1) ** 2 / 8,
    g = (x: number) => x / (x * (1 - k) + k);
  const geometry = g(nl) * g(nv);
  const reflection = (dielectricF0(surface.ior) * surface.specular) / 50;
  const ao = 1 - (surface.occlusion / 100) * 0.65,
    trans = surface.transmission / 100,
    sss = surface.subsurface / 100;
  const emission = hexRgb(surface.emissionColor);
  return base.map((value, i) => {
    const c = srgbToLinear(clamp01(value));
    const f0 = mix(clamp01(reflection), c, m),
      f = fresnelSchlick(vh, f0);
    const spec = (distribution * geometry * f) / Math.max(0.001, 4 * nl * nv);
    const diffuse = (1 - f) * (1 - m) * c * (1 - trans) * (nl + sss * (1 - nl) * 0.45);
    const coat =
      (surface.clearcoat / 100) *
      fresnelSchlick(vh, 0.04) *
      Math.pow(nh, Math.max(8, 80 * (1 - r)));
    return clamp01(
      linearToSrgb(
        Math.max(
          0,
          c * ambient * ao * (1 - trans * 0.65) +
            power * (diffuse + spec * nl + coat) +
            (srgbToLinear(emission[i]) * surface.emission) / 100,
        ),
      ),
    );
  }) as unknown as Vec3;
}
export function surfaceAlpha(surface: PbrSurface, normalView = 1) {
  const f = fresnelSchlick(normalView, dielectricF0(surface.ior));
  return clamp01((surface.opacity / 100) * (1 - (surface.transmission / 100) * (1 - f)));
}
