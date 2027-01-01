import { curveCircle } from "@pod/utils/geometry";
import { paragraphMeasureContext } from "./paragraph-layout";

export type InkBounds = { minX: number; maxX: number; minY: number; maxY: number };
export function graphemes(text: string) {
  return typeof Intl.Segmenter === "function"
    ? Array.from(
        new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text),
        (item) => item.segment,
      )
    : Array.from(text);
}

/** Font ink metrics use the browser's own shaping engine for the full run,
 * including kerning, ligatures, joining, emoji and bidi. */
export function measuredInk(
  ctx: CanvasRenderingContext2D,
  text: string,
  size: number,
  spacing = 0,
) {
  const nativeSpacing = "letterSpacing" in ctx;
  if (nativeSpacing) ctx.letterSpacing = `${spacing}px`;
  const m = ctx.measureText(text);
  const extra = nativeSpacing || !spacing ? 0 : Math.max(0, graphemes(text).length - 1) * spacing;
  const advance = Math.max(0, m.width + extra);
  const align =
    ctx.textAlign === "center"
      ? 0.5
      : ctx.textAlign === "right" ||
          (ctx.textAlign === "end" && ctx.direction !== "rtl") ||
          (ctx.textAlign === "start" && ctx.direction === "rtl")
        ? 1
        : 0;
  const left = Number.isFinite(m.actualBoundingBoxLeft)
    ? m.actualBoundingBoxLeft + extra * align
    : advance * align;
  const right = Number.isFinite(m.actualBoundingBoxRight)
    ? m.actualBoundingBoxRight + extra * (1 - align)
    : advance * (1 - align);
  return {
    advance,
    minX: -left,
    maxX: right,
    minY: -(Number.isFinite(m.actualBoundingBoxAscent) ? m.actualBoundingBoxAscent : size * 0.8),
    maxY: Number.isFinite(m.actualBoundingBoxDescent) ? m.actualBoundingBoxDescent : size * 0.2,
    fontAscent: Number.isFinite(m.fontBoundingBoxAscent) ? m.fontBoundingBoxAscent : size * 0.8,
    fontDescent: Number.isFinite(m.fontBoundingBoxDescent) ? m.fontBoundingBoxDescent : size * 0.2,
  };
}

function corners(box: InkBounds) {
  return [box.minX, box.maxX].flatMap((x) => [box.minY, box.maxY].map((y) => ({ x, y })));
}
function union(points: { x: number; y: number }[]): InkBounds {
  return points.length
    ? points.reduce(
        (box, point) => ({
          minX: Math.min(box.minX, point.x),
          maxX: Math.max(box.maxX, point.x),
          minY: Math.min(box.minY, point.y),
          maxY: Math.max(box.maxY, point.y),
        }),
        { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity },
      )
    : { minX: 0, maxX: 0, minY: 0, maxY: 0 };
}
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
export function requiresShapedCurve(text: string, direction: "ltr" | "rtl" = "ltr") {
  return (
    direction === "rtl" ||
    !/^[\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]*$/u.test(
      text,
    )
  );
}
/** The native curve renderer and resize metrics use identical circle geometry,
 * font baseline, grapheme centres, letter spacing and anchor distance. Set the
 * authored font on ctx before calling; the input segments may carry colors. */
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
  ctx.textBaseline = "alphabetic";
  ctx.direction = direction;
  ctx.textAlign = "left";
  const shaped = requiresShapedCurve(text, direction);
  const whole = measuredInk(ctx, text, size, shaped ? spacing : 0);
  const baseline = (whole.fontAscent - whole.fontDescent) / 2;
  ctx.textAlign = "center";
  let prefix = "",
    advance = 0;
  const runs = shaped
    ? []
    : segments.map((segment) => {
        prefix += segment.glyph;
        const previous = advance;
        advance = measuredInk(ctx, prefix, size, 0).advance;
        return { ...segment, position: (previous + advance) / 2 };
      });
  const total = shaped ? whole.advance : advance + Math.max(0, runs.length - 1) * spacing;
  const offset = startOffset - (anchor === "middle" ? total / 2 : anchor === "end" ? total : 0);
  const glyphs = runs.flatMap(({ position, ...segment }, i) => {
    const distance = offset + position + i * spacing;
    return distance < 0 || distance > circle.length
      ? []
      : [{ ...segment, ...curvePoint(circle, distance), distance }];
  });
  return { glyphs, shaped, baseline, whole, total, offset, circle };
}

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
  const ctx = paragraphMeasureContext();
  if (!ctx) return { minX: 0, maxX: 0, minY: 0, maxY: 0 };
  ctx.font = `${size}px ${JSON.stringify(fontFamily)}`;
  ctx.textBaseline = "alphabetic";
  ctx.direction = direction;
  ctx.textAlign = align;
  const whole = measuredInk(ctx, text, size, spacing);
  const shift = (whole.fontAscent - whole.fontDescent) / 2;
  if (curveRadius) {
    const circle = curveCircle(curveRadius, size, align === "center");
    if (circle.radius > 0 && Number.isFinite(circle.radius)) {
      const layout = layoutCurveGlyphs(
        ctx,
        text,
        size,
        spacing,
        circle,
        align === "center" ? "middle" : align === "right" ? "end" : "start",
        graphemes(text).map((glyph) => ({ glyph })),
        direction,
      );
      const points: { x: number; y: number }[] = [];
      const add = (position: { x: number; y: number; rotation: number }, box: InkBounds) => {
        const c = Math.cos(position.rotation),
          s = Math.sin(position.rotation);
        points.push(
          ...corners(box).map((point) => ({
            x: position.x + c * point.x - s * point.y,
            y: position.y + s * point.x + c * point.y,
          })),
        );
      };
      if (layout.shaped) {
        // Conservative envelope of the continuous shaped-run strips. Include
        // the two clipped ends and enough intermediate samples for extrema.
        const start = Math.max(0, layout.offset + layout.whole.minX);
        const end = Math.min(circle.length, layout.offset + layout.whole.maxX);
        const n = Math.max(1, Math.min(2048, Math.ceil((end - start) / Math.max(0.5, size / 16))));
        if (end >= start)
          for (let i = 0; i <= n; i++)
            add(curvePoint(circle, start + ((end - start) * i) / n), {
              minX: 0,
              maxX: 0,
              minY: layout.whole.minY + layout.baseline,
              maxY: layout.whole.maxY + layout.baseline,
            });
      } else {
        ctx.textAlign = "center";
        for (const glyph of layout.glyphs) {
          const ink = measuredInk(ctx, glyph.glyph, size, 0);
          add(glyph, {
            ...ink,
            minY: ink.minY + layout.baseline,
            maxY: ink.maxY + layout.baseline,
          });
        }
      }
      return union(points);
    }
  }
  const tx = Math.tan((skewX * Math.PI) / 180),
    ty = Math.tan((skewY * Math.PI) / 180);
  return union(
    corners({ ...whole, minY: whole.minY + shift, maxY: whole.maxY + shift }).map(({ x, y }) => ({
      x: x + y * tx,
      y: y + (x + y * tx) * ty,
    })),
  );
}
