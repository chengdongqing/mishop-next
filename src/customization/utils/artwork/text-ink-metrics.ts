import {
  curveInkBounds,
  layoutCurve,
  layoutText,
  ink,
  graphemes,
  measureContext,
} from "render-lattice/canvas";
import type { TextLayer } from "render-lattice/core";
import { applyAffine } from "render-lattice/core";
import { curveCircle } from "@pod/utils/geometry";
export { graphemes };
export type InkBounds = { minX: number; maxX: number; minY: number; maxY: number };
export type TextInkOptions = {
  text: string;
  fontFamily: string;
  fontSize: number;
  spacing: number;
  align: "left" | "center" | "right";
  curveRadius?: number;
  skewX?: number;
  skewY?: number;
  direction?: "ltr" | "rtl";
};

export function curvePoint(circle: ReturnType<typeof curveCircle>, distance: number) {
  const angle = circle.startAngle + (circle.direction * distance) / circle.radius;
  return {
    x: Math.cos(angle) * circle.radius,
    y: circle.centerY + Math.sin(angle) * circle.radius,
    rotation: angle + (circle.direction * Math.PI) / 2,
  };
}
/** Curves containing joining/reordering scripts are painted as one shaped run
 * bent into narrow strips instead of splitting their glyphs. */

export function measuredInk(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  spacing = 0,
) {
  if ("letterSpacing" in ctx) ctx.letterSpacing = `${spacing}px`;
  const m = ink(ctx, text, size);
  return {
    advance: m.advance,
    minX: m.left,
    maxX: m.right,
    minY: m.top,
    maxY: m.bottom,
    fontAscent: m.ascent,
    fontDescent: m.descent,
  };
}
function curveFromCircle(circle: ReturnType<typeof curveCircle>, offset?: number) {
  return {
    radius: circle.radius,
    center: { x: 0, y: circle.centerY },
    startAngle: (circle.startAngle * 180) / Math.PI,
    sweep: 360,
    direction: circle.direction === 1 ? ("clockwise" as const) : ("counterclockwise" as const),
    ...(offset !== undefined ? { offset } : {}),
  };
}
/** Regression interface, now backed by the library's shaped curve layout. */
export function layoutCurveGlyphs<T extends { glyph: string }>(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  spacing: number,
  circle: ReturnType<typeof curveCircle>,
  anchor: "start" | "middle" | "end",
  segments: T[],
  direction: "ltr" | "rtl" = "ltr",
  startOffset = anchor === "middle" ? circle.length / 2 : anchor === "end" ? circle.length : 0,
) {
  const family =
    ctx.font
      .split(/\d+(?:\.\d+)?px\s+/)
      .pop()
      ?.replace(/^["']|["']$/g, "") || "Arial";
  const layout = layoutCurve(
    {
      id: "measure",
      type: "text",
      x: 0,
      y: 0,
      width: 1,
      height: 1,
      text,
      fontSize: size,
      fontFamily: family,
      letterSpacing: spacing,
      align: anchor === "middle" ? "center" : anchor === "end" ? "right" : "left",
      direction,
      curve: curveFromCircle(circle, startOffset),
      runs: segments.map((segment) => ({ text: segment.glyph })),
    },
    ctx,
  );
  return { ...layout, whole: { advance: layout.advance }, total: layout.advance, circle };
}
/** Measure the precise same positioned glyph runs that the shared renderer
 * will draw on the final artwork. The remaining skew is stored merchant data. */
export function measureTextInk(options: TextInkOptions): InkBounds {
  const {
    text,
    fontFamily,
    fontSize: size,
    spacing,
    align,
    curveRadius,
    skewX = 0,
    skewY = 0,
    direction = "ltr",
  } = options;
  const layer: TextLayer = {
    id: "measure",
    type: "text",
    x: 0,
    y: 0,
    width: 1,
    height: 1,
    text,
    fontFamily,
    fontSize: size,
    align,
    direction,
    letterSpacing: spacing,
    wrap: false,
    autoFit: false,
    placement: { x: 0, baseline: "font-center", anchor: align },
  };
  const circle = curveRadius ? curveCircle(curveRadius, size, align === "center") : undefined;
  if (circle && circle.radius > 0 && Number.isFinite(circle.radius)) {
    layer.curve = curveFromCircle(circle);
    delete layer.placement;
    const bounds = curveInkBounds(layer);
    return { minX: bounds.left, minY: bounds.top, maxX: bounds.right, maxY: bounds.bottom };
  }
  const b = layoutText(layer, measureContext()).bounds;
  const sx = Math.tan((skewX * Math.PI) / 180),
    sy = Math.tan((skewY * Math.PI) / 180);
  const corners = [b.left, b.right].flatMap((x) =>
    [b.top, b.bottom].map((y) => applyAffine([1, sy, sx, 1 + sx * sy, 0, 0], { x, y })),
  );
  return {
    minX: Math.min(...corners.map((p) => p.x)),
    maxX: Math.max(...corners.map((p) => p.x)),
    minY: Math.min(...corners.map((p) => p.y)),
    maxY: Math.max(...corners.map((p) => p.y)),
  };
}
