export const finishes = ["deboss", "gold", "silver", "laser", "emboss"] as const;
export type Finish = (typeof finishes)[number];
export type Lighting = { angle: number; power: number };
export type Material = {
  finish: Finish;
  intensity: number;
  depth: number;
  texture: number;
  roughness: number;
  color: string;
  lighting?: Lighting;
};
export const defaultLight: Lighting = { angle: 225, power: 72 };
export function newMaterial(finish: Finish): Material {
  return {
    finish,
    intensity: 75,
    depth: 55,
    texture: 25,
    roughness: 20,
    color: {
      gold: "#dca638",
      silver: "#b7c5d8",
      laser: "#301608",
      emboss: "#b56e42",
      deboss: "#632f17",
    }[finish],
  };
}
function clamp(value: number | undefined, fallback: number, max = 100) {
  return typeof value === "number" && Number.isFinite(value)
    ? Math.min(max, Math.max(0, value))
    : fallback;
}
export function lighting(value?: Lighting): Lighting {
  return {
    angle: clamp(value?.angle, defaultLight.angle, 360),
    power: clamp(value?.power, defaultLight.power),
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
    depth: clamp(value.depth, defaults.depth),
    texture: clamp(value.texture, defaults.texture),
    roughness: clamp(value.roughness, defaults.roughness),
    ...(value.lighting ? { lighting: lighting(value.lighting) } : {}),
  };
}
