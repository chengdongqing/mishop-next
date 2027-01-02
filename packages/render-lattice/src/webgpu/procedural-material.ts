import type { Finish } from "./material-parameters.js";

export const isProceduralFinish = (finish: Finish) =>
  finish === "brushed" || finish === "titanium" || finish === "holographic" || finish === "custom";

const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** MATERIAL LAB light bands and thin-film diffraction, evaluated in local
 * surface coordinates. The alpha mask is independent of material color. */
export function proceduralChannel(
  finish: Finish,
  base: number,
  channel: number,
  x: number,
  y: number,
  lx: number,
  ly: number,
  power: number,
  roughness: number,
  grain: number,
  edge = 0,
  metallic = 0,
  iridescence = 0,
): number {
  if (finish === "custom") {
    const metal = proceduralChannel("brushed", base, channel, x, y, lx, ly, power, roughness, grain);
    const rainbow = proceduralChannel("holographic", base, channel, x, y, lx, ly, power, roughness, grain);
    return clamp(mix(mix(base, metal, metallic), rainbow, iridescence) * (1 + edge * 0.7));
  }
  const band = x * 0.72 + y * 0.34 - lx * 0.73 - ly * 0.41;
  const broad = Math.exp(-4.3 * band * band);
  const glint = Math.exp(-mix(65, 18, roughness) * (band - 0.22) ** 2);
  const second = Math.exp(-28 * (band + 0.55) ** 2);
  const titanium = finish === "titanium";
  let color =
    base * ((titanium ? 0.67 : 0.7) + (titanium ? 0.5 : 0.38) * broad + 0.18 * second + grain) +
    (titanium ? [0.78, 0.86, 0.99][channel] : [0.9, 0.94, 1][channel]) *
      ((titanium ? 0.1 : 0.22) * broad + 0.12 * glint);
  if (finish === "holographic") {
    const phase = x * 0.52 + y * 0.23 + lx * 0.64 - ly * 0.31;
    const spectrum = 0.64 + 0.22 * Math.cos(2 * Math.PI * (phase + channel / 3));
    const diffraction = (0.5 + 0.5 * Math.cos(2 * Math.PI * (phase * 2.7 + grain * 0.14))) ** 7;
    color =
      mix(base * 0.68, spectrum, 0.66) * (0.69 + 0.36 * broad + grain) +
      [0.84, 0.91, 1][channel] * (0.19 * glint + 0.1 * diffraction + 0.1 * broad);
  }
  return clamp(mix(base, color, power) * (1 + edge * 0.7));
}
