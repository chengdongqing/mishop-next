import type { TextLayer, TextRun } from "../../core/scene.js";

export interface Ink {
  advance: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  ascent: number;
  descent: number;
}
export function graphemes(text: string): string[] {
  return typeof Intl.Segmenter === "function"
    ? Array.from(
        new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
        ({ segment }) => segment,
      )
    : Array.from(text);
}
export function canvas(width = 1, height = 1): HTMLCanvasElement {
  const surface = document.createElement("canvas");
  surface.width = Math.max(1, Math.ceil(width));
  surface.height = Math.max(1, Math.ceil(height));
  return surface;
}
let measurement: CanvasRenderingContext2D | undefined;
export function measureContext() {
  return (measurement ??= canvas().getContext("2d")!);
}
const generic =
  /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|ui-serif|ui-sans-serif|ui-monospace|emoji|math|fangsong)$/i;
export function fontString(layer: TextLayer, size: number, weight = layer.fontWeight ?? "normal") {
  const family = layer.fontFamily || "sans-serif";
  return `${layer.fontStyle ?? "normal"} ${weight} ${size}px ${family.includes(",") || generic.test(family) || /^["']/.test(family) ? family : JSON.stringify(family)}`;
}
export async function fontReady(layer: TextLayer) {
  if (!document.fonts) return;
  const weights = new Set([
    layer.fontWeight ?? "normal",
    ...(layer.runs ?? []).map((run) => run.fontWeight ?? layer.fontWeight ?? "normal"),
  ]);
  await Promise.all(
    [...weights].map((weight) =>
      document.fonts.load(
        fontString(layer, Math.max(1, layer.fontSize ?? 16), weight),
        layer.text || "Mg",
      ),
    ),
  );
}
export function style(
  ctx: CanvasRenderingContext2D,
  font: string,
  align: CanvasTextAlign,
  direction: "ltr" | "rtl",
  spacing: number,
) {
  ctx.font = font;
  ctx.fontKerning = "normal";
  ctx.textAlign = align;
  ctx.direction = direction;
  ctx.textBaseline = "alphabetic";
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`;
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
}
/** Actual run ink and advance, rather than nominal CSS line boxes. Contextual
 * shaping and emoji fallback are performed by the browser's Canvas engine. */
export function ink(ctx: CanvasRenderingContext2D, text: string, size: number): Ink {
  const m = ctx.measureText(text),
    a = m.width;
  const factor =
    ctx.textAlign === "center"
      ? 0.5
      : ctx.textAlign === "right" ||
          (ctx.textAlign === "end" && ctx.direction !== "rtl") ||
          (ctx.textAlign === "start" && ctx.direction === "rtl")
        ? 1
        : 0;
  const finite = (n: number, fallback: number) => (Number.isFinite(n) ? n : fallback);
  return {
    advance: a,
    left: -finite(m.actualBoundingBoxLeft, a * factor),
    right: finite(m.actualBoundingBoxRight, a * (1 - factor)),
    top: -finite(m.actualBoundingBoxAscent, size * 0.8),
    bottom: finite(m.actualBoundingBoxDescent, size * 0.2),
    ascent: finite(m.fontBoundingBoxAscent, size * 0.8),
    descent: finite(m.fontBoundingBoxDescent, size * 0.2),
  };
}
export interface StyledRun {
  text: string;
  fill: string;
  weight: number | string;
}
export function sourceRuns(layer: TextLayer, overrideFill?: string): StyledRun[] {
  const fill = overrideFill ?? layer.fill ?? "#000",
    weight = layer.fontWeight ?? "normal";
  if (layer.runs?.length && layer.runs.map((r) => r.text).join("") === layer.text)
    return layer.runs.map((r: TextRun) => ({
      text: r.text,
      fill: overrideFill ?? r.fill ?? fill,
      weight: r.fontWeight ?? weight,
    }));
  return [{ text: layer.text, fill, weight }];
}
export function sliceRuns(runs: readonly StyledRun[], start: number, end: number) {
  let offset = 0;
  const result: StyledRun[] = [];
  for (const r of runs) {
    const stop = offset + r.text.length;
    if (stop > start && offset < end)
      result.push({
        ...r,
        text: r.text.slice(Math.max(0, start - offset), Math.min(r.text.length, end - offset)),
      });
    offset = stop;
  }
  return result;
}
/** Consecutive font-weight runs share shaping across all color boundaries. */
export function weightGroups(runs: StyledRun[]) {
  const groups: { weight: number | string; runs: StyledRun[]; text: string }[] = [];
  for (const r of runs) {
    const previous = groups.at(-1);
    if (previous?.weight === r.weight) {
      previous.runs.push(r);
      previous.text += r.text;
    } else groups.push({ weight: r.weight, runs: [r], text: r.text });
  }
  return groups;
}
