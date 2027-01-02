import { defaultSurface, normalizeSurface, type PbrSurface } from "material-lattice";
export const presetFinishes = [
  "deboss",
  "gold",
  "silver",
  "laser",
  "emboss",
  "brushed",
  "titanium",
  "holographic",
] as const;
export const finishes = [...presetFinishes, "custom"] as const;
export type Finish = (typeof finishes)[number];
// Elevation is optional in saved artwork from before the 3D light control.
export type Lighting = { angle: number; power: number; elevation?: number };
export type ResolvedLighting = Required<Lighting>;
export type Material = {
  finish: Finish;
  intensity: number;
  depth: number;
  texture: number;
  roughness: number;
  color: string;
  lighting?: Lighting;
  metallic?: number;
  iridescence?: number;
  surface?: PbrSurface;
};
export const defaultLight: ResolvedLighting = { angle: 225, power: 72, elevation: 45 };
export function newMaterial(finish: Finish): Material {
  if (finish === "custom")
    return {
      finish,
      color: "#808080",
      intensity: 100,
      depth: 0,
      texture: 0,
      roughness: 50,
      metallic: 0,
      iridescence: 0,
      surface: defaultSurface(),
    };
  return {
    finish,
    intensity: ["brushed", "titanium", "holographic"].includes(finish) ? 100 : 75,
    depth: 55,
    texture: 25,
    roughness: 20,
    color: {
      gold: "#dca638",
      silver: "#b7c5d8",
      laser: "#301608",
      emboss: "#b56e42",
      deboss: "#632f17",
      brushed: "#9eadbd",
      titanium: "#4a4f54",
      holographic: "#7a91ab",
    }[finish],
  };
}
function clamp(value: number | undefined, fallback: number, max = 100) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(0, value))
    : fallback;
}
export function lighting(value?: Lighting): ResolvedLighting {
  return {
    angle: clamp(value?.angle, defaultLight.angle, 360),
    power: clamp(value?.power, defaultLight.power),
    elevation: clamp(value?.elevation, defaultLight.elevation, 90),
  };
}
/** Relative to the legacy 45-degree light: a higher light creates a shorter
 * cast shadow and less lateral relief; a low light makes surface detail stand
 * out. Cap the grazing angle so a slider can never produce infinite offsets. */
export function lightGeometry(value?: Lighting) {
  const { elevation } = lighting(value);
  if (elevation === 45) return { relief: 1, shadow: 1, vertical: 1 };
  const radians = (elevation * Math.PI) / 180;
  const horizontal = elevation === 90 ? 0 : Math.cos(radians);
  const vertical = Math.sin(radians);
  return {
    relief: horizontal / Math.SQRT1_2,
    shadow: Math.min(3, horizontal / Math.max(0.001, vertical)),
    vertical: vertical / Math.SQRT1_2,
  };
}
export function material(value?: Material): Material | undefined {
  if (!value || !finishes.includes(value.finish)) return;
  const defaults = newMaterial(value.finish);
  return {
    finish: value.finish,
    color:
      typeof value.color === "string" && /^#[0-9a-f]{6}$/i.test(value.color)
        ? value.color
        : defaults.color,
    intensity: clamp(value.intensity, defaults.intensity),
    depth:
      value.finish === "custom"
        ? Math.min(100, Math.max(-100, Number.isFinite(value.depth) ? value.depth : 0))
        : clamp(value.depth, defaults.depth),
    ...(value.finish === "custom"
      ? { metallic: clamp(value.metallic, 0), iridescence: clamp(value.iridescence, 0) }
      : {}),
    texture: clamp(value.texture, defaults.texture),
    roughness: clamp(value.roughness, defaults.roughness),
    ...(value.finish === "custom" && value.surface
      ? { surface: normalizeSurface(value.surface) }
      : {}),
    ...(value.lighting ? { lighting: lighting(value.lighting) } : {}),
  };
}

export const materialNames = {
  deboss: "压印",
  gold: "烫金",
  silver: "烫银",
  laser: "激光雕刻",
  emboss: "浮雕",
  brushed: "拉丝金属",
  titanium: "深钛金属",
  holographic: "镭射材质",
} as const;
export type MaterialCategoryInput = {
  id?: number;
  name: string;
  type: "1" | "2" | "3";
  showThumbnails: boolean;
  items: { id?: number; name: string; material: Material }[];
};
export function defaultMaterialCategory(): MaterialCategoryInput {
  return {
    name: "钱包工艺",
    type: "1",
    showThumbnails: true,
    items: presetFinishes.map((finish) => ({
      name: materialNames[finish],
      material: {
        ...newMaterial(finish),
        ...(
          {
            deboss: { intensity: 78, depth: 70, texture: 36, roughness: 32 },
            gold: { intensity: 90, depth: 30, texture: 12, roughness: 12 },
            silver: { intensity: 88, depth: 25, texture: 14, roughness: 17 },
            laser: { intensity: 82, depth: 35, texture: 52, roughness: 55 },
            emboss: { intensity: 84, depth: 78, texture: 25, roughness: 26 },
            brushed: { intensity: 100, depth: 38, texture: 48, roughness: 32 },
            titanium: { intensity: 100, depth: 40, texture: 30, roughness: 40 },
            holographic: { intensity: 100, depth: 24, texture: 18, roughness: 12 },
          } as const
        )[finish],
      },
    })),
  };
}
