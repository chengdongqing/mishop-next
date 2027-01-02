import { normalizeSurface, type PbrSurface } from "material-lattice";
import type { Lighting, Material } from "../core/scene.js";

export const finishes = ["deboss", "gold", "silver", "laser", "emboss", "brushed", "titanium", "holographic", "custom"] as const;
export type Finish = (typeof finishes)[number];
export type ResolvedLighting = { angle: number; elevation: number; power: number };
export type ResolvedMaterial = {
  finish: Finish;
  color: string;
  depth: number;
  roughness: number;
  intensity: number;
  texture: number;
  lighting?: Lighting;
  metallic?: number;
  iridescence?: number;
  surface?: PbrSurface;
};

const palette: Record<Finish, string> = {
  gold: "#dca638",
  silver: "#b7c5d8",
  laser: "#301608",
  emboss: "#b56e42",
  deboss: "#632f17",
      brushed: "#9eadbd",
      titanium: "#4a4f54",
      holographic: "#7a91ab",
      custom: "#808080",
};
function clamp(value: number | undefined, fallback: number, max = 100): number {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(0, value))
    : fallback;
}
/** Angles are clockwise screen-space degrees. Elevation is 0–90 degrees;
 * material parameters and light intensity use the authored 0–100 percentages. */
export function resolveLighting(value?: Lighting): ResolvedLighting {
  return {
    angle: clamp(value?.angle, 225, 360),
    elevation: clamp(value?.elevation, 45, 90),
    power: clamp(value?.intensity, 72),
  };
}
export function resolveMaterial(value: Material): ResolvedMaterial {
  const type = String(value.type);
  const finish = (type === "engrave" ? "laser" : type) as Finish;
  if (!finishes.includes(finish)) throw Error("Unknown material finish");
  let color = value.color ?? palette[finish];
  if (/^#[0-9a-f]{3}$/i.test(color)) color = "#" + color.slice(1).split("").map((c) => c+c).join("");
  if (!/^#[0-9a-f]{6}$/i.test(color)) color = palette[finish];
  return {
    finish,
    color,
    depth: finish === "custom" ? Math.min(100, Math.max(-100, Number.isFinite(value.depth) ? value.depth! : 0)) : clamp(value.depth, 55),
    ...(finish === "custom" ? { metallic: clamp(value.metallic, 0), iridescence: clamp(value.iridescence, 0) } : {}),
    ...(finish === "custom" && value.surface ? { surface: normalizeSurface(value.surface) } : {}),
    roughness: clamp(value.roughness, 20),
    intensity: clamp(value.intensity, 75),
    texture: clamp((value as Material & {texture?:number}).texture, 25),
    lighting: value.lighting,
  };
}
