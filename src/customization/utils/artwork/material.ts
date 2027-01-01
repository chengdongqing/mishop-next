export const finishes = ["deboss", "gold", "silver", "laser", "emboss"] as const;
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
};
export const defaultLight: ResolvedLighting = { angle: 225, power: 72, elevation: 45 };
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
    depth: clamp(value.depth, defaults.depth),
    texture: clamp(value.texture, defaults.texture),
    roughness: clamp(value.roughness, defaults.roughness),
    ...(value.lighting ? { lighting: lighting(value.lighting) } : {}),
  };
}
