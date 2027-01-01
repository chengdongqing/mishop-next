import type { TextLayer } from "../../core/scene.js";
import { fontString, graphemes, ink, style, weightGroups, type StyledRun } from "./metrics.js";
import type { TextLayout } from "./layout.js";

type ColoredGlyph = { glyph: string; fill: string };
function visualRuns(runs: ColoredGlyph[], direction: "rtl" | "ltr") {
  const groups: { direction: "rtl" | "ltr"; glyphs: ColoredGlyph[] }[] = [];
  let current = direction;
  for (const run of runs) {
    if (/^\p{Number}/u.test(run.glyph)) current = "ltr";
    else if (
      /^[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u.test(
        run.glyph,
      )
    )
      current = "rtl";
    else if (/^\p{Letter}/u.test(run.glyph)) current = "ltr";
    const group = groups.at(-1);
    if (group?.direction === current) group.glyphs.push(run);
    else groups.push({ direction: current, glyphs: [run] });
  }
  return direction === "rtl" ? groups.reverse() : groups;
}
/** Hard color stops are applied to the whole shaped run. This retains kerning,
 * ligatures, and contextual letters rather than rendering colored letters in
 * isolation. Directional groups only choose color boundaries. */
export function colorStops(
  ctx: CanvasRenderingContext2D,
  runs: StyledRun[],
  text: string,
  x: number,
  size: number,
  direction: "ltr" | "rtl",
) {
  const m = ink(ctx, text, size),
    glyphs = runs.flatMap((run) => graphemes(run.text).map((glyph) => ({ glyph, fill: run.fill })));
  const intervals: { from: number; to: number; fill: string }[] = [];
  let offset = 0;
  ctx.save();
  ctx.textAlign = "left";
  for (const group of visualRuns(glyphs, direction)) {
    ctx.direction = group.direction;
    const advance = ink(ctx, group.glyphs.map((g) => g.glyph).join(""), size).advance;
    let prefix = "",
      last = 0;
    for (const glyph of group.glyphs) {
      prefix += glyph.glyph;
      const next = ink(ctx, prefix, size).advance;
      intervals.push({
        from: offset + (group.direction === "rtl" ? advance - next : last),
        to: offset + (group.direction === "rtl" ? advance - last : next),
        fill: glyph.fill,
      });
      last = next;
    }
    offset += advance;
  }
  ctx.restore();
  const ratio = offset > 0 ? m.advance / offset : 1;
  for (const span of intervals) {
    span.from *= ratio;
    span.to *= ratio;
  }
  intervals.sort((a, b) => a.from - b.from);
  const start = Math.min(0, m.left) - 1,
    end = Math.max(m.advance, m.right) + 1;
  if (!intervals.length || end <= start) return null;
  intervals[0].from = start;
  intervals[intervals.length - 1].to = end;
  const stops: { offset: number; color: string }[] = [];
  const stop = (v: number) => Math.max(0, Math.min(1, (v - start) / (end - start)));
  for (const span of intervals) {
    if (span.to <= span.from) continue;
    stops.push(
      { offset: stop(span.from), color: span.fill },
      { offset: stop(span.to), color: span.fill },
    );
  }
  return { x1: x + start, x2: x + end, stops };
}
function runGradient(...args: Parameters<typeof colorStops>) {
  const paint = colorStops(...args);
  if (!paint) return args[1][0]?.fill ?? "transparent";
  const gradient = args[0].createLinearGradient(paint.x1, 0, paint.x2, 0);
  for (const stop of paint.stops) gradient.addColorStop(stop.offset, stop.color);
  return gradient;
}
export interface GlyphPaint {
  fill?: string;
  stroke?: string;
  strokeWidth?: number;
  fillOnly?: boolean;
  strokeOnly?: boolean;
}
/** Draw weighted groups on one alphabetic baseline. Same-font groups always
 * remain a single native run even when every grapheme has a separate color. */
export function drawStyledLine(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  text: string,
  runs: StyledRun[],
  x: number,
  y: number,
  size: number,
  spacing: number,
  align: CanvasTextAlign,
  direction: "ltr" | "rtl",
  paint: GlyphPaint = {},
) {
  const width = Math.max(0, paint.strokeWidth ?? layer.strokeWidth ?? 0),
    stroke = paint.stroke ?? layer.stroke;
  const positions = positionRuns(ctx, layer, text, runs, x, size, spacing, align, direction);
  for (const group of positions) {
    style(ctx, group.font, "left", direction, spacing);
    if (!paint.fillOnly && stroke && stroke !== "none" && width > 0) {
      ctx.lineWidth = width;
      ctx.strokeStyle = stroke;
      ctx.strokeText(group.text, group.origin, y);
    }
  }
  for (const group of positions) {
    if (paint.strokeOnly) continue;
    style(ctx, group.font, "left", direction, spacing);
    const colors = new Set(group.runs.map((r) => r.fill));
    if (paint.fill !== undefined) ctx.fillStyle = paint.fill;
    else if (colors.size <= 1) ctx.fillStyle = group.runs[0]?.fill ?? layer.fill ?? "#000";
    else ctx.fillStyle = runGradient(ctx, group.runs, group.text, group.origin, size, direction);
    ctx.fillText(group.text, group.origin, y);
  }
}
export function drawTextLayout(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  layout: TextLayout,
  paint: GlyphPaint = {},
) {
  for (const line of layout.lines)
    if (line.text)
      drawStyledLine(
        ctx,
        layer,
        line.text,
        line.runs,
        line.x,
        line.y,
        layout.size,
        layout.spacing,
        layout.align,
        layout.direction,
        paint,
      );
}

/** Both backends use physical left edges. SVG start/end alone would mirror
 * the anchor in RTL and separate tspan elements can change shaping. */
export function positionRuns(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  text: string,
  runs: StyledRun[],
  x: number,
  size: number,
  spacing: number,
  align: CanvasTextAlign,
  direction: "ltr" | "rtl",
) {
  const source = runs.length
    ? runs
    : [{ text, fill: layer.fill ?? "#000", weight: layer.fontWeight ?? "normal" }];
  const groups = weightGroups(source).map((group) => {
    const font = fontString(layer, size, group.weight);
    style(ctx, font, "left", direction, spacing);
    return { ...group, font, advance: ink(ctx, group.text, size).advance };
  });
  const total = groups.reduce((n, g) => n + g.advance, 0);
  let left = x - (align === "center" ? total / 2 : align === "right" ? total : 0);
  const order = direction === "rtl" ? [...groups].reverse() : groups;

  const positions = order.map((group) => {
    const origin = left;
    left += group.advance;
    return { ...group, origin };
  });

  return positions;
}
