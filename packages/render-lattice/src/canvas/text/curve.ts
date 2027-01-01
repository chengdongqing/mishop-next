import type { TextLayer } from "../../core/scene.js";
import {
  canvas,
  fontString,
  graphemes,
  ink,
  measureContext,
  sourceRuns,
  style,
  weightGroups,
  type StyledRun,
} from "./metrics.js";
import { drawStyledLine, type GlyphPaint } from "./draw.js";
const radians = (degrees: number) => (degrees * Math.PI) / 180;
type Arc = {
  cx: number;
  cy: number;
  radius: number;
  start: number;
  direction: number;
  length: number;
};
export function curveGeometry(layer: TextLayer): Arc {
  const curve = layer.curve!;
  const radius = Math.max(0.1, Math.abs(curve.radius));
  const direction =
    curve.direction === "counterclockwise"
      ? -1
      : curve.direction === "clockwise"
        ? 1
        : (curve.sweep ?? 120) < 0
          ? -1
          : 1;
  return {
    cx: curve.center?.x ?? layer.width / 2,
    cy: curve.center?.y ?? layer.height / 2,
    radius,
    start: radians(curve.startAngle ?? (direction === 1 ? -150 : -30)),
    direction,
    length: radius * radians(Math.min(360, Math.abs(curve.sweep ?? 120))),
  };
}
function point(arc: Arc, distance: number) {
  const a = arc.start + (arc.direction * distance) / arc.radius;
  return {
    x: arc.cx + Math.cos(a) * arc.radius,
    y: arc.cy + Math.sin(a) * arc.radius,
    rotation: a + (arc.direction * Math.PI) / 2,
  };
}
const simple =
  /^[\p{Script=Latin}\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}\p{Script=Cyrillic}\p{Script=Greek}\p{Script=Common}\p{Script=Inherited}]*$/u;
export interface CurveLayout {
  arc: Arc;
  size: number;
  spacing: number;
  baseline: number;
  offset: number;
  advance: number;
  left: number;
  right: number;
  top: number;
  bottom: number;
  shaped: boolean;
  runs: StyledRun[];
  direction: "ltr" | "rtl";
  glyphs: {
    glyph: string;
    fill: string;
    weight: number | string;
    distance: number;
    x: number;
    y: number;
    rotation: number;
  }[];
}
export function layoutCurve(
  layer: TextLayer,
  ctx: CanvasRenderingContext2D = measureContext(),
): CurveLayout {
  const arc = curveGeometry(layer),
    direction = layer.direction ?? "ltr",
    runs = sourceRuns(layer),
    original = Math.max(0.5, layer.fontSize ?? 32);
  let size = original;
  const segments = runs.flatMap((run) =>
    graphemes(run.text).map((glyph) => ({ glyph, fill: run.fill, weight: run.weight })),
  );
  const shaped =
    direction === "rtl" ||
    !simple.test(layer.text) ||
    segments.length > 512 ||
    weightGroups(runs).length > 1;
  function at(size: number) {
    const spacing = ((layer.letterSpacing ?? 0) * size) / original,
      groups = weightGroups(runs);
    let advance = 0,
      left = 0,
      right = 0,
      top = 0,
      bottom = 0,
      asc = 0,
      desc = 0;
    for (const group of groups) {
      style(ctx, fontString(layer, size, group.weight), "left", direction, shaped ? spacing : 0);
      const m = ink(ctx, group.text, size);
      left = Math.min(left, advance + m.left);
      right = Math.max(right, advance + m.right);
      top = Math.min(top, m.top);
      bottom = Math.max(bottom, m.bottom);
      asc = Math.max(asc, m.ascent);
      desc = Math.max(desc, m.descent);
      advance += m.advance;
    }
    const measuredAdvance = advance;
    if (!shaped) advance += Math.max(0, segments.length - 1) * spacing;
    const baseline = (asc - desc) / 2;
    return {
      spacing,
      advance,
      left,
      right: Math.max(right, advance),
      top: top + baseline,
      bottom: bottom + baseline,
      baseline,
      measuredAdvance,
    };
  }
  let m = at(size);
  if (layer.autoFit !== false && m.advance > arc.length && arc.length > 0) {
    let low = 0.5,
      high = size;
    for (let i = 0; i < 13; i++) {
      const mid = (low + high) / 2;
      if (at(mid).advance <= arc.length) low = mid;
      else high = mid;
    }
    size = low;
    m = at(size);
  }
  const offset =
    layer.curve?.offset ??
    (layer.align === "left"
      ? 0
      : layer.align === "right"
        ? arc.length - m.advance
        : (arc.length - m.advance) / 2);
  let prefix = "",
    previous = 0;
  style(ctx, fontString(layer, size), "left", direction, 0);
  const glyphs = shaped
    ? []
    : segments.flatMap((item, i) => {
        prefix += item.glyph;
        const next = ink(ctx, prefix, size).advance;
        const distance = offset + (previous + next) / 2 + i * m.spacing;
        previous = next;
        return distance < 0 || distance > arc.length
          ? []
          : [{ ...item, distance, ...point(arc, distance) }];
      });
  return { ...m, arc, size, offset, shaped, runs, direction, glyphs };
}
/** Union of actual rotated glyph ink boxes; shaped scripts use the continuous
 * polar strip's occupied angular interval, not the entire circle. */
export function curveInkBounds(
  layer: TextLayer,
  layout: CurveLayout = layoutCurve(layer),
  ctx: CanvasRenderingContext2D = measureContext(),
) {
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  const add = (x: number, y: number) => {
    bounds.left = Math.min(bounds.left, x);
    bounds.top = Math.min(bounds.top, y);
    bounds.right = Math.max(bounds.right, x);
    bounds.bottom = Math.max(bounds.bottom, y);
  };
  if (!layout.shaped) {
    for (const glyph of layout.glyphs) {
      style(ctx, fontString(layer, layout.size, glyph.weight), "center", layout.direction, 0);
      const m = ink(ctx, glyph.glyph, layout.size),
        c = Math.cos(glyph.rotation),
        s = Math.sin(glyph.rotation);
      for (const x of [m.left, m.right])
        for (const localY of [m.top + layout.baseline, m.bottom + layout.baseline])
          add(glyph.x + x * c - localY * s, glyph.y + x * s + localY * c);
    }
  } else {
    const { arc, offset } = layout;
    const start = Math.max(0, offset + layout.left),
      end = Math.min(arc.length, offset + layout.right);
    if (end >= start) {
      const distances = [start, end];
      const a = arc.start + (arc.direction * start) / arc.radius,
        b = arc.start + (arc.direction * end) / arc.radius;
      for (
        let k = Math.ceil(Math.min(a, b) / (Math.PI / 2));
        k <= Math.floor(Math.max(a, b) / (Math.PI / 2));
        k++
      ) {
        const d = (((k * Math.PI) / 2 - arc.start) * arc.radius) / arc.direction;
        if (d >= start && d <= end) distances.push(d);
      }
      for (const d of distances) {
        const angle = arc.start + (arc.direction * d) / arc.radius;
        for (const y of [layout.top, layout.bottom]) {
          const r = arc.radius - arc.direction * y;
          add(arc.cx + r * Math.cos(angle), arc.cy + r * Math.sin(angle));
        }
      }
    }
  }
  if (!Number.isFinite(bounds.left)) return { left: 0, top: 0, right: 0, bottom: 0 };
  return bounds;
}
type Warp = { surface: HTMLCanvasElement; x: number; y: number; scale: number };
const cache = new Map<string, Warp>();
let pixels = 0;
const budget = 8_000_000;
function retain(key: string, value: Warp) {
  const count = value.surface.width * value.surface.height;
  while (cache.size && (cache.size >= 32 || pixels + count > budget)) {
    const id = cache.keys().next().value!;
    const old = cache.get(id)!;
    pixels -= old.surface.width * old.surface.height;
    old.surface.width = old.surface.height = 0;
    cache.delete(id);
  }
  cache.set(key, value);
  pixels += count;
}
/** Bend the shaped whole-run raster by inverse polar mapping. Premultiplied
 * bilinear sampling keeps Arabic joins, Indic clusters, bidi, and color stops
 * intact along the continuous curved baseline, without SVG paths. */
function warpCurve(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  layout: CurveLayout,
  paint: GlyphPaint,
) {
  const { arc, offset, baseline } = layout,
    pad = (paint.strokeWidth ?? layer.strokeWidth ?? 0) / 2 + 2;
  const sx = layout.left - pad,
    sy = Math.min(0, layout.top) - pad,
    right = layout.right + pad,
    bottom = Math.max(0, layout.bottom) + pad;
  const sw = right - sx,
    sh = bottom - sy,
    start = Math.max(0, offset + sx),
    end = Math.min(arc.length, offset + right);
  if (!(end > start && sw > 0 && sh > 0)) return;
  const candidates = [start, end];
  for (let i = -8; i <= 8; i++) {
    const distance = (((i * Math.PI) / 2 - arc.start) * arc.radius) / arc.direction;
    if (distance > start && distance < end) candidates.push(distance);
  }
  let minX = Infinity,
    minY = Infinity,
    maxX = -Infinity,
    maxY = -Infinity;
  for (const d of candidates) {
    const p = point(arc, d);
    for (const y of [sy, bottom]) {
      const x = p.x - Math.sin(p.rotation) * y,
        py = p.y + Math.cos(p.rotation) * y;
      minX = Math.min(minX, x);
      maxX = Math.max(maxX, x);
      minY = Math.min(minY, py);
      maxY = Math.max(maxY, py);
    }
  }
  minX -= 1;
  minY -= 1;
  maxX += 1;
  maxY += 1;
  const w = maxX - minX,
    h = maxY - minY,
    m = ctx.getTransform(),
    resolution = Math.max(1, Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
  const scale = Math.min(
    4,
    Math.ceil(resolution * 2) / 2,
    4096 / Math.max(w, h, sw, sh),
    Math.sqrt(3_000_000 / Math.max(w * h, sw * sh)),
  );
  if (!(scale > 0) || !Number.isFinite(scale)) return;
  const key = JSON.stringify([
    layer.text,
    layer.fontFamily,
    layer.fontSize,
    layer.fontWeight,
    layer.fontStyle,
    layer.runs,
    layer.fill,
    layer.stroke,
    layer.strokeWidth,
    layer.align,
    layout.arc,
    layout.size,
    layout.spacing,
    layout.direction,
    paint,
    scale,
  ]);
  let cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
  } else {
    const source = canvas(sw * scale, sh * scale),
      c = source.getContext("2d", { willReadFrequently: true })!;
    c.setTransform(scale, 0, 0, scale, -sx * scale, -sy * scale);
    drawStyledLine(
      c,
      layer,
      layer.text,
      layout.runs,
      0,
      baseline,
      layout.size,
      layout.spacing,
      "left",
      layout.direction,
      paint,
    );
    const input = c.getImageData(0, 0, source.width, source.height).data,
      surface = canvas(w * scale, h * scale),
      out = surface.getContext("2d")!,
      image = out.createImageData(surface.width, surface.height),
      data = image.data,
      tau = Math.PI * 2;
    for (let iy = 0; iy < surface.height; iy++)
      for (let ix = 0; ix < surface.width; ix++) {
        const x = minX + (ix + 0.5) / scale - arc.cx,
          y = minY + (iy + 0.5) / scale - arc.cy;
        const theta = ((((Math.atan2(y, x) - arc.start) * arc.direction) % tau) + tau) % tau,
          distance = theta * arc.radius;
        if (distance < start || distance > end) continue;
        const u = (distance - offset - sx) * scale - 0.5,
          v = (arc.direction * (arc.radius - Math.hypot(x, y)) - sy) * scale - 0.5;
        if (u < -1 || v < -1 || u > source.width || v > source.height) continue;
        const x0 = Math.floor(u),
          y0 = Math.floor(v),
          fx = u - x0,
          fy = v - y0;
        let a = 0,
          r = 0,
          g = 0,
          b = 0;
        for (let oy = 0; oy < 2; oy++)
          for (let ox = 0; ox < 2; ox++) {
            const px = x0 + ox,
              py = y0 + oy;
            if (px < 0 || py < 0 || px >= source.width || py >= source.height) continue;
            const index = (py * source.width + px) * 4,
              weight = input[index + 3] * (ox ? fx : 1 - fx) * (oy ? fy : 1 - fy);
            a += weight;
            r += input[index] * weight;
            g += input[index + 1] * weight;
            b += input[index + 2] * weight;
          }
        if (a > 0) {
          const i = (iy * surface.width + ix) * 4;
          data[i] = r / a;
          data[i + 1] = g / a;
          data[i + 2] = b / a;
          data[i + 3] = a;
        }
      }
    out.putImageData(image, 0, 0);
    source.width = source.height = 0;
    cached = { surface, x: minX, y: minY, scale };
    retain(key, cached);
  }
  ctx.drawImage(
    cached.surface,
    cached.x,
    cached.y,
    cached.surface.width / cached.scale,
    cached.surface.height / cached.scale,
  );
}
export function drawCurve(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  layout: CurveLayout,
  paint: GlyphPaint = {},
) {
  if (layout.shaped) {
    warpCurve(ctx, layer, layout, paint);
    return;
  }
  const width = Math.max(0, paint.strokeWidth ?? layer.strokeWidth ?? 0),
    stroke = paint.stroke ?? layer.stroke;
  for (const outline of [true, false]) {
    if (outline ? paint.fillOnly || !stroke || stroke === "none" || !width : paint.strokeOnly)
      continue;
    for (const glyph of layout.glyphs) {
      ctx.save();
      ctx.translate(glyph.x, glyph.y);
      ctx.rotate(glyph.rotation);
      style(ctx, fontString(layer, layout.size, glyph.weight), "center", layout.direction, 0);
      if (outline) {
        ctx.lineWidth = width;
        ctx.strokeStyle = stroke!;
        ctx.strokeText(glyph.glyph, 0, layout.baseline);
      } else {
        ctx.fillStyle = paint.fill ?? glyph.fill;
        ctx.fillText(glyph.glyph, 0, layout.baseline);
      }
      ctx.restore();
    }
  }
}
