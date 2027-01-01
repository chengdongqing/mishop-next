import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import { curveCircle } from "@pod/utils/geometry";
import { loadFont } from "@pod/utils/text";
import {
  curvePoint,
  graphemes,
  layoutCurveGlyphs,
  measuredInk,
} from "@pod/utils/artwork/text-ink-metrics";
import { layoutParagraph } from "@pod/utils/artwork/paragraph-layout";
import { wrappedTextInset } from "@pod/utils/artwork/text-sizing";
import { getText, getTextAnchor, getLetterSpacing } from "@pod/utils/artwork/textLayerUtils";
import { material, newMaterial, type Finish, type Lighting } from "@pod/utils/artwork/material";
import { shadowPaint } from "@pod/utils/artwork/shadow";
import { createMaterialPainter } from "./material-webgl";
import { describeTextTexture, prepareTextTexture } from "./text-texture";
import type { LayerPaint } from "./paint";

type Draw = (ctx: CanvasRenderingContext2D) => void;
type ColorRun = { glyph: string; fill: string };
export type NativeTextOptions = {
  editor?: boolean;
  zoom?: number;
  cachedRect?: BoundingRect | null;
  light?: Lighting;
  hoverFinish?: Finish | "none" | null;
  material2D?: boolean;
  isActive?: boolean;
  loadImage?: (url: string) => Promise<HTMLImageElement>;
};
type TextStyle = {
  font: string;
  size: number;
  spacing: number;
  align: CanvasTextAlign;
  direction: "ltr" | "rtl";
  fill: string;
  stroke: string;
  strokeWidth: number;
};
const deg = (value: number) => (value * Math.PI) / 180;
const canPaint = (color?: string) => !!color && color !== "none";

function styleText(ctx: CanvasRenderingContext2D, style: TextStyle) {
  ctx.font = style.font;
  ctx.textAlign = style.align;
  ctx.direction = style.direction;
  ctx.textBaseline = "alphabetic";
  if ("letterSpacing" in ctx) ctx.letterSpacing = style.spacing + "px";
  ctx.lineJoin = "round";
  ctx.lineCap = "round";
  ctx.lineWidth = Math.max(0.001, style.strokeWidth);
}

function colorRuns(text: string, fill: string) {
  const colors = fill.includes(",") ? fill.split(",") : [];
  let i = 0;
  return graphemes(text).map((glyph) => ({
    glyph,
    fill: colors.length
      ? glyph === " "
        ? colors[i % colors.length]
        : colors[i++ % colors.length]
      : fill,
  }));
}

// Resolve directional runs without breaking the text's own shaping. The browser
// still performs contextual glyph layout for the entire line; these runs only
// position the hard color stops.
function visualRuns(runs: ColorRun[], direction: "ltr" | "rtl") {
  const groups: { direction: "ltr" | "rtl"; glyphs: ColorRun[] }[] = [];
  let current = direction;
  for (const run of runs) {
    // Hebrew/Arabic and adjacent joining scripts. Numbers remain LTR.
    if (/^\p{Number}/u.test(run.glyph)) current = "ltr";
    else if (
      /^[\p{Script=Arabic}\p{Script=Hebrew}\p{Script=Syriac}\p{Script=Thaana}\p{Script=Nko}\p{Script=Adlam}]/u.test(
        run.glyph,
      )
    )
      current = "rtl";
    else if (/^\p{Letter}/u.test(run.glyph)) current = "ltr";
    const group = groups[groups.length - 1];
    if (group?.direction === current) group.glyphs.push(run);
    else groups.push({ direction: current, glyphs: [run] });
  }
  return direction === "rtl" ? groups.reverse() : groups;
}

/** Shape the entire line once, even if its glyphs use different colors. Hard
 * gradient stops preserve ligatures and joining marks, avoiding O(n) full
 * fillText calls and avoiding re-shaping isolated characters. */
function drawLine(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  style: TextStyle,
  runs?: ColorRun[],
) {
  styleText(ctx, style);
  if (canPaint(style.stroke) && style.strokeWidth > 0) {
    ctx.strokeStyle = style.stroke;
    ctx.strokeText(text, x, y);
  }
  if (!runs || !style.fill.includes(",")) {
    if (canPaint(style.fill)) {
      ctx.fillStyle = style.fill;
      ctx.fillText(text, x, y);
    }
    return;
  }
  const ink = measuredInk(ctx, text, style.size, style.spacing);
  const factor =
    style.align === "center"
      ? 0.5
      : style.align === "right" ||
          (style.align === "end" && style.direction !== "rtl") ||
          (style.align === "start" && style.direction === "rtl")
        ? 1
        : 0;
  const left = x - ink.advance * factor;
  const intervals: { from: number; to: number; fill: string }[] = [];
  ctx.save();
  ctx.textAlign = "left";
  let runStart = 0;
  for (const group of visualRuns(runs, style.direction)) {
    ctx.direction = group.direction;
    let prefix = "",
      previous = 0;
    const advance = measuredInk(
      ctx,
      group.glyphs.map((run) => run.glyph).join(""),
      style.size,
      style.spacing,
    ).advance;
    for (const run of group.glyphs) {
      prefix += run.glyph;
      const next = measuredInk(ctx, prefix, style.size, style.spacing).advance;
      const from = runStart + (group.direction === "rtl" ? advance - next : previous);
      const to = runStart + (group.direction === "rtl" ? advance - previous : next);
      intervals.push({ from, to, fill: run.fill });
      previous = next;
    }
    runStart += advance;
  }
  ctx.restore();
  // Match the full shaped run's total width even if a measured run boundary
  // has different kerning. Include outer glyph bearings in the edge colors.
  const ratio = runStart > 0 ? ink.advance / runStart : 1;
  for (const span of intervals) {
    span.from *= ratio;
    span.to *= ratio;
  }
  intervals.sort((a, b) => a.from - b.from);
  const start = Math.min(0, ink.minX + ink.advance * factor) - 1;
  const end = Math.max(ink.advance, ink.maxX + ink.advance * factor) + 1;
  if (end <= start || intervals.length === 0) return;
  intervals[0].from = start;
  intervals[intervals.length - 1].to = end;
  const gradient = ctx.createLinearGradient(left + start, 0, left + end, 0);
  const stop = (x: number) => Math.max(0, Math.min(1, (x - start) / (end - start)));
  for (const { from, to, fill } of intervals) {
    if (to <= from) continue;
    const color = canPaint(fill) ? fill : "transparent";
    try {
      gradient.addColorStop(stop(from), color);
      gradient.addColorStop(stop(to), color);
    } catch {
      // A malformed palette entry should not make the whole text disappear.
      gradient.addColorStop(stop(from), "transparent");
      gradient.addColorStop(stop(to), "transparent");
    }
  }
  ctx.fillStyle = gradient;
  ctx.fillText(text, x, y);
}

function apply(ctx: CanvasRenderingContext2D, t: DOMMatrix) {
  ctx.transform(t.a, t.b, t.c, t.d, t.e, t.f);
}

const shadowScratch = new WeakMap<CanvasRenderingContext2D, HTMLCanvasElement>();
/** Group shadow is applied once after all glyphs are composed. */
function withShadow(
  draw: Draw,
  transform: DOMMatrix,
  shadow: ReturnType<typeof shadowPaint>,
): Draw {
  const probe = document.createElement("canvas");
  probe.width = probe.height = 1;
  const color = probe.getContext("2d", { willReadFrequently: true })!;
  color.fillStyle = shadow.floodColor ?? "#000";
  color.globalAlpha = shadow.floodOpacity;
  color.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = color.getImageData(0, 0, 1, 1).data;
  probe.width = probe.height = 0;
  const shadowColor = `rgba(${r},${g},${b},${a / 255})`;
  return (ctx) => {
    const m = ctx.getTransform();
    const world = m.multiply(transform);
    const x = world.a * shadow.dx + world.c * shadow.dy;
    const y = world.b * shadow.dx + world.d * shadow.dy;
    const scale = Math.sqrt(Math.abs(world.a * world.d - world.b * world.c));
    const blur = Math.max(0, shadow.stdDeviation) * scale;
    const pad = Math.min(
      512,
      Math.ceil(Math.max(Math.abs(x), Math.abs(y)) + blur * 3),
      Math.max(0, Math.floor((4096 - Math.max(ctx.canvas.width, ctx.canvas.height)) / 2)),
    );
    let scratch = shadowScratch.get(ctx);
    if (!scratch) {
      scratch = document.createElement("canvas");
      shadowScratch.set(ctx, scratch);
    }
    const w = ctx.canvas.width + 2 * pad,
      h = ctx.canvas.height + 2 * pad;
    if (scratch.width !== w) scratch.width = w;
    if (scratch.height !== h) scratch.height = h;
    const c = scratch.getContext("2d");
    if (!c) return draw(ctx);
    c.resetTransform();
    c.clearRect(0, 0, w, h);
    c.save();
    c.setTransform(m.a, m.b, m.c, m.d, m.e + pad, m.f + pad);
    draw(c);
    c.restore();
    ctx.save();
    ctx.resetTransform();
    ctx.shadowColor = shadowColor;
    ctx.shadowOffsetX = x;
    ctx.shadowOffsetY = y;
    ctx.shadowBlur = 2 * blur;
    ctx.drawImage(scratch, -pad, -pad);
    ctx.restore();
  };
}

type Warp = { surface: HTMLCanvasElement; x: number; y: number; scale: number };
const warpCache = new Map<object, Warp>();
const warpBudget = 8_000_000;
let warpPixels = 0;
function dropWarp(key: object) {
  const previous = warpCache.get(key);
  if (!previous) return;
  warpCache.delete(key);
  warpPixels -= previous.surface.width * previous.surface.height;
  previous.surface.width = previous.surface.height = 0;
}
function keepWarp(key: object, value: Warp) {
  dropWarp(key);
  const pixels = value.surface.width * value.surface.height;
  while (warpCache.size && (warpPixels + pixels > warpBudget || warpCache.size >= 32))
    dropWarp(warpCache.keys().next().value!);
  warpCache.set(key, value);
  warpPixels += pixels;
}

/** Preserve the browser's full contextual shaping for curved Arabic, Indic,
 * bidi and other complex text. Render one strip, then bend it continuously
 * using inverse polar mapping with bilinear premultiplied sampling. The warp
 * is retained at the requested device scale; no SVG path or DOM is involved. */
function shapedCurve(
  text: string,
  style: TextStyle,
  layout: ReturnType<typeof layoutCurveGlyphs<ColorRun>>,
  runs: ColorRun[],
  release: (() => void)[],
): Draw {
  const key = {};
  release.push(() => dropWarp(key));
  return (ctx) => {
    const { circle, offset, whole, baseline } = layout;
    const pad = style.strokeWidth / 2 + 2;
    const sx = Math.min(0, whole.minX) - pad;
    const sy = Math.min(0, whole.minY + baseline) - pad;
    const right = Math.max(whole.maxX, whole.advance) + pad;
    const bottom = Math.max(0, whole.maxY + baseline) + pad;
    const sw = right - sx,
      sh = bottom - sy;
    const start = Math.max(0, offset + sx),
      end = Math.min(circle.length, offset + right);
    if (end <= start || !sw || !sh) return;
    // Compute a tight local bounding rectangle for a bent strip.
    const candidates = [start, end];
    for (let i = -4; i <= 8; i++) {
      const angle = (i * Math.PI) / 2;
      const distance = ((angle - circle.startAngle) * circle.radius) / circle.direction;
      if (distance > start && distance < end) candidates.push(distance);
    }
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity;
    for (const distance of candidates) {
      const p = curvePoint(circle, distance);
      for (const y of [sy, bottom]) {
        const x = p.x - Math.sin(p.rotation) * y;
        const py = p.y + Math.cos(p.rotation) * y;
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
      h = maxY - minY;
    const m = ctx.getTransform();
    const dpr = Math.max(1, Math.hypot(m.a, m.b), Math.hypot(m.c, m.d));
    const scale = Math.min(
      4,
      Math.ceil(dpr * 2) / 2,
      4096 / Math.max(w, h, sw, sh),
      Math.sqrt(4_000_000 / Math.max(w * h, sw * sh)),
    );
    if (!Number.isFinite(scale) || scale <= 0) return;
    let cached = warpCache.get(key);
    if (cached && cached.scale === scale) {
      warpCache.delete(key);
      warpCache.set(key, cached);
    } else {
      dropWarp(key);
      const source = document.createElement("canvas");
      source.width = Math.max(1, Math.ceil(sw * scale));
      source.height = Math.max(1, Math.ceil(sh * scale));
      const c = source.getContext("2d", { willReadFrequently: true })!;
      c.setTransform(scale, 0, 0, scale, -sx * scale, -sy * scale);
      drawLine(c, text, 0, baseline, { ...style, align: "left" }, runs);
      const p = c.getImageData(0, 0, source.width, source.height);
      const surface = document.createElement("canvas");
      surface.width = Math.max(1, Math.ceil(w * scale));
      surface.height = Math.max(1, Math.ceil(h * scale));
      const out = surface.getContext("2d")!;
      const image = out.createImageData(surface.width, surface.height);
      const data = image.data,
        input = p.data,
        stride = source.width;
      const tau = Math.PI * 2;
      for (let iy = 0; iy < surface.height; iy++) {
        const y = minY + (iy + 0.5) / scale - circle.centerY;
        for (let ix = 0; ix < surface.width; ix++) {
          const x = minX + (ix + 0.5) / scale;
          let theta = (Math.atan2(y, x) - circle.startAngle) * circle.direction;
          theta = ((theta % tau) + tau) % tau;
          const distance = theta * circle.radius;
          if (distance < start || distance > end) continue;
          const u = (distance - offset - sx) * scale - 0.5;
          const v = (circle.direction * (circle.radius - Math.hypot(x, y)) - sy) * scale - 0.5;
          if (u < -1 || v < -1 || u > source.width || v > source.height) continue;
          const x0 = Math.floor(u),
            y0 = Math.floor(v);
          const fx = u - x0,
            fy = v - y0;
          let alpha = 0,
            r = 0,
            g = 0,
            b = 0;
          for (let oy = 0; oy < 2; oy++)
            for (let ox = 0; ox < 2; ox++) {
              const px = x0 + ox,
                py = y0 + oy;
              if (px < 0 || py < 0 || px >= source.width || py >= source.height) continue;
              const index = (py * stride + px) * 4;
              const a = input[index + 3] * (ox ? fx : 1 - fx) * (oy ? fy : 1 - fy);
              alpha += a;
              r += input[index] * a;
              g += input[index + 1] * a;
              b += input[index + 2] * a;
            }
          if (alpha <= 0) continue;
          const index = (iy * surface.width + ix) * 4;
          data[index] = r / alpha;
          data[index + 1] = g / alpha;
          data[index + 2] = b / alpha;
          data[index + 3] = alpha;
        }
      }
      out.putImageData(image, 0, 0);
      source.width = source.height = 0;
      cached = { surface, x: minX, y: minY, scale };
      keepWarp(key, cached);
    }
    ctx.drawImage(
      cached.surface,
      cached.x,
      cached.y,
      cached.surface.width / cached.scale,
      cached.surface.height / cached.scale,
    );
  };
}

/** Direct authored text-layer adapter. All geometry and styling derive from
 * the layer model; neither editor nor preview needs SVG nodes or serialization. */
export async function prepareNativeTextPaint(
  layer: IArtworkLayer,
  options: NativeTextOptions = {},
): Promise<LayerPaint> {
  const { tools, property } = layer;
  const {
    editor = false,
    zoom = 1,
    cachedRect,
    light,
    hoverFinish,
    isActive,
    loadImage,
    material2D,
  } = options;
  const paragraph = layer.type === "paragraph";
  const left = (cachedRect?.left ?? tools.left) * zoom;
  const top = (cachedRect?.top ?? tools.top) * zoom;
  const width = (cachedRect?.width ?? tools.width) * zoom;
  const height = (cachedRect?.height ?? tools.height) * zoom;
  const angle = cachedRect?.angle ?? tools.angle;
  const size = (tools.__fontSize ?? tools.fontSize ?? 0) * zoom;
  if (!Number.isFinite(size) || size <= 0) return { animated: false, draw() {} };
  const family = tools.fontFamily || "Arial";
  if (tools.fontUrl && tools.fontFamily) await loadFont(tools.fontFamily, tools.fontUrl);
  const fontFamily = JSON.stringify(family);
  const direction = paragraph && property.individuation_paragraph?.rightToLeft ? "rtl" : "ltr";
  const anchor = getTextAnchor(layer);
  const text = getText(layer);
  const spacing =
    getLetterSpacing(
      paragraph ? { ...tools, fontSize: tools.__fontSize ?? tools.fontSize } : tools,
      !paragraph && property.base_text?.scaleOn && property.base_text.fixedWidth
        ? (editor ? zoom : 1) *
            (property.base_text.fixedWidth /
              (editor ? tools.width : (tools.__width ?? tools.width)))
        : zoom,
    ) ?? 0;
  const saved = material(tools.material);
  const effect =
    paragraph || (editor && hoverFinish === "none")
      ? undefined
      : editor && hoverFinish && hoverFinish !== "none" && hoverFinish !== saved?.finish
        ? newMaterial(hoverFinish)
        : saved;
  const curved = !paragraph && !!tools.curveEnable && !!tools.curveRadius;
  const sx = Math.tan(
    deg(!curved && tools.skewEnable && !tools.curveEnable ? (tools.skewX ?? 0) : 0),
  );
  const sy = Math.tan(
    deg(!curved && tools.skewEnable && !tools.curveEnable ? (tools.skewY ?? 0) : 0),
  );
  const pivotX = paragraph ? width / 2 : 0,
    pivotY = paragraph ? height / 2 : 0;
  const transform = new DOMMatrix()
    .translate(left + pivotX, top + pivotY)
    .rotate(angle)
    .multiply(new DOMMatrix([1, sy, 0, 1, 0, 0]))
    .translate(-pivotX, -pivotY);
  const inkX = paragraph ? 0 : (tools.textInkOffsetX ?? 0) * zoom;
  const inkTransform = transform.translate(inkX, -inkX * sy);
  const glyphTransform = inkTransform.multiply(new DOMMatrix([1, 0, sx, 1, 0, 0]));
  const style: TextStyle = {
    font: size + "px " + fontFamily,
    size,
    spacing,
    direction,
    align: anchor === "middle" ? "center" : anchor === "end" ? "end" : "start",
    fill: tools.fill ?? "transparent",
    stroke: tools.strokeEnable ? (tools.stroke ?? "none") : "none",
    strokeWidth: tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) * zoom : 0,
  };
  const measure = document.createElement("canvas").getContext("2d")!;
  styleText(measure, style);
  const runs = colorRuns(text, style.fill);
  const paragraphLayout = paragraph
    ? layoutParagraph(
        measure,
        {
          text,
          width,
          height,
          inset: wrappedTextInset(width, size, style.strokeWidth),
          lineHeight: tools.lineHeight || 1,
          manual: !!property.individuation_paragraph?.inputLineLimit,
          top: property.base_paragraph?.verticalAlign === "top",
          align: tools.textAlign ?? "center",
          skewX: tools.skewEnable ? tools.skewX : 0,
          skewY: tools.skewEnable ? tools.skewY : 0,
        },
        { font: style.font, size, spacing, stroke: style.strokeWidth, direction },
      )
    : undefined;
  const circle = curved
    ? curveCircle(tools.curveRadius!, (tools.fontSize ?? size) * zoom, tools.textAlign === "center")
    : undefined;
  const curve =
    circle && circle.radius > 0 && Number.isFinite(circle.radius)
      ? layoutCurveGlyphs(measure, text, size, spacing, circle, anchor, runs, direction)
      : undefined;
  styleText(measure, style);
  const metrics = measuredInk(measure, text, size, spacing);
  const baseline = (metrics.fontAscent - metrics.fontDescent) / 2;
  const release: (() => void)[] = [];
  function glyphPainter(paintStyle: TextStyle): Draw {
    const color = paintStyle.fill.includes(",") ? runs : colorRuns(text, paintStyle.fill);
    const warp = curve?.shaped ? shapedCurve(text, paintStyle, curve, color, release) : undefined;
    return (ctx) => {
      ctx.save();
      try {
        apply(ctx, glyphTransform);
        styleText(ctx, paintStyle);
        if (paragraphLayout) {
          const lineStyle: TextStyle = {
            ...paintStyle,
            font: paragraphLayout.font,
            size: paragraphLayout.fontSize,
            spacing: paragraphLayout.spacing,
            align: tools.textAlign === "center" || !tools.textAlign ? "center" : tools.textAlign,
          };
          for (const line of paragraphLayout.lines)
            drawLine(
              ctx,
              line.text,
              line.x,
              line.y,
              lineStyle,
              paintStyle.fill.includes(",") ? colorRuns(line.text, paintStyle.fill) : undefined,
            );
        } else if (curve && warp) {
          warp(ctx);
        } else if (curve) {
          ctx.textAlign = "center";
          if ("letterSpacing" in ctx) ctx.letterSpacing = "0px";
          for (const outline of [true, false]) {
            if (
              outline
                ? !canPaint(paintStyle.stroke) || !paintStyle.strokeWidth
                : !canPaint(paintStyle.fill)
            )
              continue;
            for (const glyph of curve.glyphs) {
              ctx.save();
              ctx.translate(glyph.x, glyph.y);
              ctx.rotate(glyph.rotation);
              if (outline) {
                ctx.strokeStyle = paintStyle.stroke;
                ctx.strokeText(glyph.glyph, 0, curve.baseline);
              } else {
                ctx.fillStyle = paintStyle.fill.includes(",") ? glyph.fill : paintStyle.fill;
                ctx.fillText(glyph.glyph, 0, curve.baseline);
              }
              ctx.restore();
            }
          }
        } else drawLine(ctx, text, 0, baseline, paintStyle, color);
      } finally {
        ctx.restore();
      }
    };
  }
  const plain = glyphPainter(style);
  const origin = { x: glyphTransform.e, y: glyphTransform.f };
  const resolveStroke = () => {
    const probe = document.createElement("canvas");
    probe.width = probe.height = 1;
    const c = probe.getContext("2d", { willReadFrequently: true })!;
    c.fillStyle = canPaint(style.stroke) ? style.stroke : "#000";
    c.fillRect(0, 0, 1, 1);
    const rgb = c.getImageData(0, 0, 1, 1).data;
    probe.width = probe.height = 0;
    return "#" + Array.from(rgb.subarray(0, 3), (v) => v.toString(16).padStart(2, "0")).join("");
  };
  const base = effect
    ? createMaterialPainter(
        glyphPainter({
          ...style,
          fill: "#ffffff",
          stroke: canPaint(style.stroke) ? "#000000" : "none",
        }),
        { effect, light, size, force2D: material2D },
        resolveStroke(),
        origin,
      )
    : plain;
  const shadow = tools.shadowEnabled
    ? withShadow(base, inkTransform, shadowPaint(tools, light, angle, zoom))
    : base;
  const geometry = { width, height, left, top, angle, fontSize: size, fontFamily, zoom };
  const tex = !effect ? describeTextTexture(layer, geometry) : undefined;
  const texture = tex ? await prepareTextTexture(tex, loadImage) : undefined;
  const drawBase =
    !paragraph ||
    !property.base_paragraph?.backgroundEnabled ||
    !property.base_paragraph.backgroundUrl ||
    tools.strokeEnable;
  return {
    animated: false,
    draw(ctx) {
      ctx.save();
      try {
        if (editor && isActive && curve && circle) {
          ctx.save();
          apply(ctx, transform);
          ctx.strokeStyle = "#00c4cc";
          ctx.lineWidth = 1;
          ctx.beginPath();
          ctx.arc(0, circle.centerY, circle.radius, 0, Math.PI * 2);
          ctx.stroke();
          ctx.restore();
        }
        if (drawBase) {
          ctx.save();
          if (paragraph) {
            const before = ctx.getTransform();
            apply(ctx, transform);
            ctx.beginPath();
            ctx.rect(0, 0, width, height);
            ctx.clip();
            ctx.setTransform(before);
          }
          shadow(ctx);
          ctx.restore();
        }
        if (editor && property.base_text?.scaleOn && property.base_text.fixedWidth && drawBase) {
          const fixed = property.base_text.fixedWidth * zoom;
          const x =
            tools.textAlign === "left" ? 0 : tools.textAlign === "right" ? -fixed : -fixed / 2;
          ctx.save();
          apply(ctx, transform);
          ctx.strokeStyle = "#32aafb";
          ctx.lineWidth = 1;
          ctx.strokeRect(x, -height / 2, fixed, height);
          ctx.restore();
        }
        texture?.(ctx);
      } finally {
        ctx.restore();
      }
    },
    dispose() {
      texture?.dispose?.();
      for (const fn of release) fn();
    },
  };
}
