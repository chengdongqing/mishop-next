import type { Neon } from "./scene.js";
export const palette = [
  [255, 49, 119],
  [155, 67, 255],
  [43, 190, 255],
  [55, 255, 151],
  [255, 223, 82],
  [255, 49, 119],
];
export const defaultNeonPalette = palette.map((c) => "rgb(" + c.join(",") + ")");
const mod = (x: number, n: number) => ((x % n) + n) % n;
const duration = (v: number | undefined, fallback: number) =>
  Number.isFinite(v) && v! > 0 ? v! : fallback;
function phase(time: number, period: number) {
  return mod(time, period) / period;
}
function sample(values: readonly number[], p: number) {
  if (values.length < 2) return values[0] ?? 1;
  const f = p * (values.length - 1),
    i = Math.min(values.length - 2, Math.floor(f));
  return values[i] + (values[i + 1] - values[i]) * (f - i);
}
function components(color: string) {
  const hex = /^#([0-9a-f]{6})$/i.exec(color);
  if (hex) return [0, 2, 4].map((i) => parseInt(hex[1].slice(i, i + 2), 16));
  const rgb = /^rgb\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i.exec(color);
  return rgb ? rgb.slice(1).map(Number) : undefined;
}
function rainbow(colors: readonly string[], time: number, period: number) {
  if (colors.length < 2) return colors[0] ?? "transparent";
  const value = phase(time, period) * (colors.length - 1),
    i = Math.min(colors.length - 2, Math.floor(value)),
    t = value - i;
  const a = components(colors[i]),
    b = components(colors[i + 1]);
  return a && b
    ? `rgb(${a.map((c, ch) => Math.round(c + (b[ch] - c) * t)).join(",")})`
    : colors[t < 0.5 ? i : i + 1];
}
export function neonFrame(effect: Neon, clock: number) {
  const mode = effect.mode ?? "static",
    time = clock * Math.max(0.01, effect.speed ?? 1),
    intensity = Math.max(0, Math.min(2, effect.intensity ?? 1));
  const colors = effect.palette?.length ? effect.palette : defaultNeonPalette;
  const color =
    mode === "rgb" || (mode === "pulse" && effect.palette?.length)
      ? rainbow(colors, time, duration(effect.colorPeriod, 6000))
      : (effect.strokeColor ?? effect.color);
  const pulse = effect.pulseValues?.length
    ? sample(effect.pulseValues, phase(time, duration(effect.pulsePeriod, 4000)))
    : mode === "pulse"
      ? 0.25 + 0.75 * (0.5 + 0.5 * Math.cos((time / 950) * Math.PI))
      : mode === "flicker"
        ? mod(time, 1200) < 80 || mod(time, 1933) > 1810
          ? 0.16
          : 0.92
        : 1;
  return {
    mode,
    intensity,
    color,
    pulse,
    phase: phase(time, duration(effect.flowPeriod, 1800)),
    colors,
  };
}
export function isAuthoredNeon(effect: Neon) {
  return !!(
    effect.palette ||
    effect.glows ||
    effect.pulseValues ||
    effect.pulsePeriod ||
    effect.colorPeriod ||
    effect.flowTarget ||
    effect.flowReference ||
    effect.flowPeriod ||
    effect.flowPadding !== undefined ||
    effect.flowCycles !== undefined ||
    effect.strokeColor !== undefined ||
    effect.fillColor !== undefined ||
    effect.pulseTarget ||
    effect.filterClip
  );
}
export interface NeonInkBounds {
  left: number;
  top: number;
  right: number;
  bottom: number;
}
export function neonGradientTrack(
  effect: Neon,
  layerWidth: number,
  ink: NeonInkBounds,
  phase: number,
) {
  const pad = Math.max(0, effect.flowPadding ?? 0),
    reference = effect.flowReference ?? "box";
  const length = reference === "ink" ? ink.right - ink.left : layerWidth;
  const period = Math.max(0.1, length + 2 * pad);
  return {
    start: (reference === "ink" ? ink.left : 0) - pad - phase * period * (effect.flowCycles ?? 1),
    period,
  };
}
