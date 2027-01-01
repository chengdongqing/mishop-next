import {
  palette,
  neonFrame,
  isAuthoredNeon,
  neonGradientTrack,
  type NeonInkBounds,
} from "../core/neon.js";
import type { TextLayer } from "../core/scene.js";
import type { CanvasPaintEnvironment } from "./environment.js";
import { canvas } from "./text/metrics.js";
import type { GlyphPaint } from "./text/draw.js";
type DrawGlyphs = (ctx: CanvasRenderingContext2D, paint?: GlyphPaint) => void;
type Surface = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
type Masks = {
  stroke: Surface;
  fill: Surface;
  glows: Surface[];
  tint: Surface;
  output: Surface;
  scale: number;
  left: number;
  top: number;
  pixels: number;
  painted: boolean;
  lastTime?: number;
};
const cache = new Map<string, Masks>();
let retained = 0;
const budget = 16_000_000;
function surface(w: number, h: number): Surface {
  const c = canvas(w, h);
  return { canvas: c, ctx: c.getContext("2d")! };
}
function clear(s: Surface) {
  s.ctx.resetTransform();
  s.ctx.globalAlpha = 1;
  s.ctx.globalCompositeOperation = "source-over";
  s.ctx.filter = "none";
  s.ctx.clearRect(0, 0, s.canvas.width, s.canvas.height);
}
function tint(mask: Surface, target: Surface, color: string | CanvasGradient) {
  clear(target);
  target.ctx.drawImage(mask.canvas, 0, 0);
  target.ctx.globalCompositeOperation = "source-in";
  target.ctx.fillStyle = color;
  target.ctx.fillRect(0, 0, target.canvas.width, target.canvas.height);
  target.ctx.globalCompositeOperation = "source-over";
}
function blurMask(mask: Surface, target: Surface, radius: number) {
  clear(target);
  if (typeof (target.ctx as Partial<CanvasRenderingContext2D>).filter === "string") {
    target.ctx.filter = `blur(${radius}px)`;
    target.ctx.drawImage(mask.canvas, 0, 0);
    target.ctx.filter = "none";
  } else {
    target.ctx.shadowColor = "black";
    target.ctx.shadowBlur = radius * 2;
    target.ctx.shadowOffsetX = target.canvas.width;
    target.ctx.drawImage(mask.canvas, -target.canvas.width, 0);
    target.ctx.shadowColor = "transparent";
  }
}
function dispose(m: Masks) {
  for (const s of [m.stroke, m.fill, ...m.glows, m.tint, m.output])
    s.canvas.width = s.canvas.height = 0;
}
function keep(key: string, value: Masks) {
  while (cache.size && (cache.size >= 32 || retained + value.pixels > budget)) {
    const id = cache.keys().next().value!,
      old = cache.get(id)!;
    cache.delete(id);
    retained -= old.pixels;
    dispose(old);
  }
  cache.set(key, value);
  retained += value.pixels;
}
/** Retained alpha masks: text outlines are blurred once at output resolution.
 * Animation only recolors and composites them; time is deterministic from the
 * RenderRequest (no hidden animation clocks, SVG or DOM filter trees). */
export function paintNeon(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  env: CanvasPaintEnvironment,
  drawGlyphs: DrawGlyphs,
  measured?: NeonInkBounds,
) {
  const effect = layer.neon!;
  if (!layer.text) return;
  const authored = isAuthoredNeon(effect);
  const glow = Math.max(0, effect.glow ?? 18),
    stroke = Math.max(0.1, effect.width ?? 2);
  const ink = measured ?? { left: 0, top: 0, right: layer.width, bottom: layer.height };
  const radii = effect.glows
    ? effect.glows.map((g) => Math.max(0, g.radius))
    : glow > 0
      ? [glow * 0.32, glow * 0.65, glow]
      : [];
  const pad = Math.ceil(Math.max(0, ...radii) * 3 + stroke / 2 + 4);
  const left =
    (authored || layer.placement || layer.inkTransform ? Math.min(0, ink.left) : 0) - pad;
  const top = (authored || layer.placement || layer.inkTransform ? Math.min(0, ink.top) : 0) - pad;
  const right =
    (authored || layer.placement || layer.inkTransform
      ? Math.max(layer.width, ink.right)
      : layer.width) + pad;
  const bottom =
    (authored || layer.placement || layer.inkTransform
      ? Math.max(layer.height, ink.bottom)
      : layer.height) + pad;
  const width = right - left,
    height = bottom - top;
  const world = ctx.getTransform(),
    resolution = Math.max(0.25, Math.hypot(world.a, world.b), Math.hypot(world.c, world.d));
  const count = 4 + radii.length,
    scale = Math.min(
      4,
      Math.ceil(resolution * 2) / 2,
      4096 / Math.max(width, height),
      Math.sqrt(3_000_000 / (width * height * count)),
    );
  if (!(scale > 0)) return;
  const key = JSON.stringify([
    layer.text,
    layer.width,
    layer.height,
    layer.fontFamily,
    layer.fontSize,
    layer.fontWeight,
    layer.fontStyle,
    layer.align,
    layer.verticalAlign,
    layer.direction,
    layer.wrap,
    layer.autoFit,
    layer.lineHeight,
    layer.letterSpacing,
    layer.curve,
    layer.runs,
    layer.placement,
    layer.inkTransform,
    layer.paragraphInset,
    layer.paragraphVerticalInset,
    layer.paragraphAnchor,
    layer.paragraphFitTransform,
    layer.paragraphFitInset,
    layer.paragraphInsetPolicy,
    layer.manualWrap,
    stroke,
    radii,
    left,
    top,
    right,
    bottom,
    scale,
  ]);
  let m = cache.get(key);
  if (m) {
    cache.delete(key);
    cache.set(key, m);
  } else {
    const w = Math.ceil(width * scale),
      h = Math.ceil(height * scale),
      strokeMask = surface(w, h),
      fill = surface(w, h),
      glows = radii.map(() => surface(w, h)),
      scratch = surface(w, h),
      output = surface(w, h);
    for (const target of [strokeMask, fill]) {
      target.ctx.setTransform(scale, 0, 0, scale, -left * scale, -top * scale);
      drawGlyphs(
        target.ctx,
        target === strokeMask
          ? { stroke: "#fff", strokeWidth: stroke, strokeOnly: true }
          : { fill: "#fff", fillOnly: true },
      );
      target.ctx.resetTransform();
    }
    glows.forEach((target, i) => blurMask(strokeMask, target, radii[i] * scale));
    m = {
      stroke: strokeMask,
      fill,
      glows,
      tint: scratch,
      output,
      scale,
      left,
      top,
      pixels: w * h * count,
      painted: false,
    };
    keep(key, m);
  }
  const { mode, intensity, color, pulse, phase, colors } = neonFrame(effect, env.time);
  clear(m.output);
  const paintMask = (mask: Surface, color: string | CanvasGradient, alpha = 1) => {
    tint(mask, m!.tint, color);
    m!.output.ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    m!.output.ctx.drawImage(m!.tint.canvas, 0, 0);
    m!.output.ctx.globalAlpha = 1;
  };
  let glowColor: string | CanvasGradient = color;
  let flowGradient: CanvasGradient | undefined;
  if (mode === "flow") {
    if (authored) {
      const track = neonGradientTrack(effect, layer.width, ink, phase);
      const first = Math.floor((left - track.start) / track.period),
        repeats = Math.max(1, Math.ceil((right - track.start) / track.period) - first);
      const start = (track.start + first * track.period - left) * m.scale;
      flowGradient = m.tint.ctx.createLinearGradient(
        start,
        0,
        start + repeats * track.period * m.scale,
        0,
      );
      for (let i = 0; i < repeats; i++)
        colors.forEach((c, j) =>
          flowGradient!.addColorStop((i + j / Math.max(1, colors.length - 1)) / repeats, c),
        );
    } else {
      const period = m.output.canvas.width,
        shift = phase * period;
      flowGradient = m.tint.ctx.createLinearGradient(-period - shift, 0, 2 * period - shift, 0);
      for (let i = 0; i < 3; i++)
        for (let j = 0; j < palette.length; j++)
          flowGradient.addColorStop(
            (i + j / (palette.length - 1)) / 3,
            `rgb(${palette[j].join(",")})`,
          );
    }
    if (effect.flowTarget !== "fill") glowColor = flowGradient;
  }
  const strokeColor =
    mode === "flow" && effect.flowTarget === "fill"
      ? (effect.strokeColor ?? effect.color)
      : glowColor;
  const fillColor = effect.fillColor ?? layer.fill ?? "#fff6f8";
  if (authored) {
    const ctx = m.output.ctx;
    ctx.save();
    if (effect.filterClip === "ink-double") {
      const w = ink.right - ink.left,
        h = ink.bottom - ink.top;
      ctx.beginPath();
      ctx.rect(
        (ink.left - w / 2 - left) * m.scale,
        (ink.top - h / 2 - top) * m.scale,
        w * 2 * m.scale,
        h * 2 * m.scale,
      );
      ctx.clip();
    }
    if (strokeColor !== "none" && strokeColor !== "transparent") {
      m.glows.forEach((mask, i) =>
        paintMask(mask, glowColor, (effect.glows?.[i]?.opacity ?? 1) * intensity * pulse),
      );
      paintMask(m.stroke, strokeColor, effect.pulseTarget === "glow" ? 1 : pulse);
    }
    ctx.restore();
    if (
      (fillColor !== "none" && fillColor !== "transparent") ||
      (mode === "flow" && effect.flowTarget === "fill")
    )
      paintMask(
        m.fill,
        mode === "flow" && effect.flowTarget === "fill" ? flowGradient! : fillColor,
        effect.pulseTarget === "glow" ? 1 : pulse,
      );
  } else {
    for (let i = m.glows.length - 1; i >= 0; i--)
      paintMask(m.glows[i], glowColor, intensity * pulse * (0.42 + i * 0.17));
    paintMask(m.stroke, glowColor, Math.max(0.25, pulse));
    if (layer.fill !== "none" && layer.fill !== "transparent")
      paintMask(m.fill, layer.fill ?? "#fff6f8", Math.max(0.4, pulse));
  }

  ctx.drawImage(
    m.output.canvas,
    m.left,
    m.top,
    m.output.canvas.width / m.scale,
    m.output.canvas.height / m.scale,
  );
}
