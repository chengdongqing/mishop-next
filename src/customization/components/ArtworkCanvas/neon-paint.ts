import { loadFont } from "@pod/utils/text";
import { NeonLayer } from "@pod/layers/neon/NeonLayer";
import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import { getText } from "@pod/utils/artwork/textLayerUtils";
import { layoutParagraph, paragraphMeasureContext } from "@pod/utils/artwork/paragraph-layout";
import { wrappedTextInset } from "@pod/utils/artwork/text-sizing";
import type { LayerPaint } from "./paint";

type Line = {
  text: string;
  x: number;
  y: number;
  font: string;
  spacing: number;
  direction?: "ltr" | "rtl";
};
type Bounds = { left: number; top: number; right: number; bottom: number };
type RGB = [number, number, number];
type Stop = { offset: number; color: string };
type Mode = "fixed" | "pulse" | "flow";
type Surface = { canvas: HTMLCanvasElement; ctx: CanvasRenderingContext2D };
type Masks = {
  stroke: Surface;
  fill: Surface;
  glows: Surface[];
  tint: Surface;
  output: Surface;
  scale: number;
  pixels: number;
  key: string;
  painted: boolean;
};

const globalPixels = 16_000_000;
const layerPixels = 3_000_000;
let retainedPixels = 0;
let measurement: CanvasRenderingContext2D | undefined;
// A newly selected animated effect starts at its bright phase. Retain the
// same epoch through text/position/scale changes within the same layer.
const clocks = new WeakMap<object, { mode: Mode; epoch: number }>();

type NeonDescriptor = {
  clockKey: object;
  mode: Mode;
  transform: DOMMatrix;
  lines: Line[];
  align: CanvasTextAlign;
  strokeWidth: number;
  strokeColor: string;
  fillColor: string;
  radii: number[];
  colors: RGB[];
  colorPeriod: number;
  pulse: number[];
  pulsePeriod: number;
  stops: Stop[];
  flowPeriod: number;
  floodColor: string;
};

function newSurface(width: number, height: number): Surface {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return { canvas, ctx: canvas.getContext("2d")! };
}
function surfaces(masks: Masks) {
  return [masks.stroke, masks.fill, ...masks.glows, masks.tint, masks.output];
}
function disposeMasks(masks: Masks) {
  for (const { canvas } of surfaces(masks)) canvas.width = canvas.height = 0;
}
function contextStyle(ctx: CanvasRenderingContext2D, line: Line, align: CanvasTextAlign) {
  ctx.font = line.font;
  ctx.textAlign = align;
  ctx.textBaseline = "alphabetic";
  ctx.direction = line.direction ?? "ltr";
  ctx.letterSpacing = `${line.spacing}px`;
}
function inkBounds(lines: Line[], align: CanvasTextAlign): Bounds | undefined {
  const ctx = (measurement ??= document.createElement("canvas").getContext("2d")!);
  const bounds = { left: Infinity, top: Infinity, right: -Infinity, bottom: -Infinity };
  for (const line of lines) {
    contextStyle(ctx, line, align);
    const m = ctx.measureText(line.text);
    bounds.left = Math.min(bounds.left, line.x - m.actualBoundingBoxLeft);
    bounds.right = Math.max(bounds.right, line.x + m.actualBoundingBoxRight);
    bounds.top = Math.min(bounds.top, line.y - m.actualBoundingBoxAscent);
    bounds.bottom = Math.max(bounds.bottom, line.y + m.actualBoundingBoxDescent);
  }
  if (
    !Object.values(bounds).every(Number.isFinite) ||
    bounds.right <= bounds.left ||
    bounds.bottom <= bounds.top
  )
    return;
  return bounds;
}
function interpolate(values: number[], position: number) {
  const i = Math.min(values.length - 2, Math.floor(position));
  const t = position - i;
  return values[i] + (values[i + 1] - values[i]) * t;
}
function animationTime(time: number, period: number, count: number) {
  return ((((time % period) + period) % period) / period) * (count - 1);
}
function colorAt(colors: RGB[], time: number, period: number) {
  const p = animationTime(time, period, colors.length);
  return `rgb(${[0, 1, 2]
    .map((ch) =>
      Math.round(
        interpolate(
          colors.map((c) => c[ch]),
          p,
        ),
      ),
    )
    .join(",")})`;
}
function parseColors(raw: string | null | undefined): RGB[] | undefined {
  const values = raw?.split(";");
  if (!values || values.length < 2 || values.some((c) => !/^#[a-f\d]{6}$/i.test(c))) return;
  return values.map((c): RGB => [
    parseInt(c.slice(1, 3), 16),
    parseInt(c.slice(3, 5), 16),
    parseInt(c.slice(5, 7), 16),
  ]);
}
function reset(surface: Surface) {
  const { canvas, ctx } = surface;
  ctx.resetTransform();
  ctx.globalAlpha = 1;
  ctx.globalCompositeOperation = "source-over";
  ctx.clearRect(0, 0, canvas.width, canvas.height);
}
function tint(mask: Surface, scratch: Surface, color: string | CanvasGradient) {
  reset(scratch);
  const ctx = scratch.ctx;
  ctx.drawImage(mask.canvas, 0, 0);
  ctx.globalCompositeOperation = "source-in";
  ctx.fillStyle = color;
  ctx.fillRect(0, 0, scratch.canvas.width, scratch.canvas.height);
  ctx.globalCompositeOperation = "source-over";
}
function blurMask(stroke: Surface, glow: Surface, radius: number) {
  reset(glow);
  const { ctx, canvas } = glow;
  // Canvas blur takes the Gaussian standard deviation, exactly like the SVG
  // feGaussianBlur. The shadow fallback covers engines without ctx.filter.
  if (typeof ctx.filter === "string") {
    ctx.filter = `blur(${radius}px)`;
    ctx.drawImage(stroke.canvas, 0, 0);
    ctx.filter = "none";
  } else {
    ctx.shadowColor = "black";
    ctx.shadowBlur = radius * 2;
    ctx.shadowOffsetX = canvas.width;
    ctx.drawImage(stroke.canvas, -canvas.width, 0);
    ctx.shadowColor = "transparent";
  }
}

export type NativeNeonOptions = {
  cachedRect?: BoundingRect | null;
  zoom?: number;
  /** Stable per-layer identity across new immutable scene snapshots. */
  clockKey?: object;
};

/** Native input for editor and preview. Layout and effect data come from the
 * authored layer, not from SVG elements, attributes, filters or animation. */
export async function prepareNativeNeonPaint(
  layer: IArtworkLayer,
  { cachedRect, zoom = 1, clockKey = layer }: NativeNeonOptions = {},
): Promise<LayerPaint> {
  if (layer.type !== "neon") throw new Error("Expected neon layer");
  const { property, tools } = layer;
  if (!property.neon) throw new Error("Missing neon settings");
  const size = (tools.__fontSize ?? tools.fontSize ?? 0) * zoom;
  const left = (cachedRect?.left ?? tools.left) * zoom;
  const top = (cachedRect?.top ?? tools.top) * zoom;
  const width = (cachedRect?.width ?? tools.width) * zoom;
  const height = (cachedRect?.height ?? tools.height) * zoom;
  const angle = cachedRect?.angle ?? tools.angle;
  if (
    ![size, left, top, width, height, angle, zoom].every(Number.isFinite) ||
    size <= 0 ||
    width <= 0 ||
    height <= 0 ||
    zoom <= 0
  )
    return { animated: false, draw() {} };
  if (tools.fontUrl && tools.fontFamily) await loadFont(tools.fontFamily, tools.fontUrl, true);
  const measure = paragraphMeasureContext();
  if (!measure) throw new Error("Canvas text measurement unavailable");
  const font = `${size}px '${tools.fontFamily || "Arial"}'`;
  const stroke = tools.strokeEnable ? Math.max(0, tools.strokeWidth ?? 0) * zoom : 0;
  const align = tools.textAlign ?? "center";
  const direction = property.individuation_paragraph?.rightToLeft ? "rtl" : "ltr";
  const layout = layoutParagraph(
    measure,
    {
      text: getText(layer),
      width,
      height,
      inset: wrappedTextInset(width, size, stroke),
      lineHeight: tools.lineHeight || 1,
      manual: false,
      top: property.base_paragraph?.verticalAlign === "top",
      align,
      skewX: tools.skewEnable ? tools.skewX : 0,
      skewY: tools.skewEnable ? tools.skewY : 0,
    },
    {
      font,
      size,
      spacing: 0,
      stroke,
      direction,
    },
  );
  const lines: Line[] = layout.lines
    .filter((line) => line.text)
    .map((line) => ({
      ...line,
      font: layout.font,
      spacing: layout.spacing,
      direction,
    }));
  const mode =
    property.neon.colorCategory === 18
      ? "pulse"
      : property.neon.colorCategory === 19
        ? "flow"
        : "fixed";
  const strokeColor =
    mode === "flow"
      ? "rgb(148,148,155)"
      : tools.stroke === "#ffffff"
        ? "rgb(246,246,246)"
        : (tools.stroke ?? "none");
  const swatches = NeonLayer.Colors.filter((item) => item.id < 18 && item.color);
  const stops = swatches.map((item, index) => ({
    offset: index / Math.max(1, swatches.length - 1),
    color: item.color!,
  }));
  const transform = new DOMMatrix()
    .translate(left, top)
    .translate(width / 2, height / 2)
    .rotate(angle)
    .translate(-width / 2, -height / 2);
  return prepareDescriptor({
    clockKey,
    mode,
    transform,
    lines,
    align,
    // Undefined SVG stroke width is one unit; preserve the authored default
    // thickness when the old mode does not explicitly set a width.
    strokeWidth: tools.strokeEnable ? (tools.strokeWidth ?? 1) * zoom : 1,
    strokeColor,
    fillColor: tools.fill ?? "none",
    radii: mode === "flow" ? [] : [5 * zoom, 10 * zoom, 15 * zoom],
    colors: parseColors(NeonLayer.AnimatedColors) ?? [],
    colorPeriod: 6000,
    pulse: [1, 0, 1, 0, 1],
    pulsePeriod: 4000,
    stops,
    flowPeriod: 1000,
    floodColor: strokeColor,
  });
}

function prepareDescriptor({
  clockKey,
  mode,
  transform,
  lines,
  align,
  strokeWidth,
  strokeColor,
  fillColor,
  radii,
  colors,
  colorPeriod,
  pulse,
  pulsePeriod,
  stops,
  flowPeriod,
  floodColor,
}: NeonDescriptor): LayerPaint {
  const measuredInk = inkBounds(lines, align);
  if (!measuredInk) return { animated: false, draw() {} };
  const ink = measuredInk;
  // Include local blur bleed without allocating a full product-sized canvas.
  const padding = Math.ceil(strokeWidth / 2 + Math.max(0, ...radii) * 3 + 2);
  const bounds = {
    left: ink.left - padding,
    top: ink.top - padding,
    right: ink.right + padding,
    bottom: ink.bottom + padding,
  };
  const width = bounds.right - bounds.left,
    height = bounds.bottom - bounds.top;
  const filterRegion = {
    x: ink.left - (ink.right - ink.left) / 2,
    y: ink.top - (ink.bottom - ink.top) / 2,
    w: (ink.right - ink.left) * 2,
    h: (ink.bottom - ink.top) * 2,
  };
  let masks: Masks | undefined;
  function release() {
    if (masks) {
      retainedPixels -= masks.pixels;
      disposeMasks(masks);
      masks = undefined;
    }
  }
  function makeMasks(scale: number, key: string): Masks {
    const w = Math.max(1, Math.ceil(width * scale)),
      h = Math.max(1, Math.ceil(height * scale));
    const stroke = newSurface(w, h),
      fill = newSurface(w, h);
    const glows = radii.map(() => newSurface(w, h));
    const tint = newSurface(w, h),
      output = newSurface(w, h);
    for (const surface of [stroke, fill]) {
      const ctx = surface.ctx;
      ctx.setTransform(scale, 0, 0, scale, -bounds.left * scale, -bounds.top * scale);
      ctx.fillStyle = ctx.strokeStyle = "black";
      ctx.lineWidth = strokeWidth;
      ctx.lineJoin = "round";
      ctx.lineCap = "round";
      for (const line of lines!) {
        contextStyle(ctx, line, align);
        if (surface === stroke) {
          // RGB's UI option has no static color; SVG animate supplies the
          // stroke. It still needs an outline mask for both color and glow.
          if (strokeWidth > 0 && (mode === "pulse" || strokeColor !== "none"))
            ctx.strokeText(line.text, line.x, line.y);
        } else ctx.fillText(line.text, line.x, line.y);
      }
      ctx.resetTransform();
    }
    for (let i = 0; i < glows.length; i++) blurMask(stroke, glows[i], radii[i] * scale);
    return {
      stroke,
      fill,
      glows,
      tint,
      output,
      scale,
      pixels: w * h * (4 + glows.length),
      key,
      painted: false,
    };
  }
  function frame(m: Masks, time: number) {
    if (mode === "fixed" && m.painted) return;
    const { output, stroke, fill, glows, scale } = m;
    reset(output);
    const ctx = output.ctx;
    const paintMask = (mask: Surface, color: string | CanvasGradient, alpha = 1) => {
      tint(mask, m.tint, color);
      ctx.globalAlpha = alpha;
      ctx.drawImage(m.tint.canvas, 0, 0);
      ctx.globalAlpha = 1;
    };
    if (mode !== "flow") {
      const color = mode === "pulse" ? colorAt(colors, time, colorPeriod) : floodColor;
      const alpha =
        mode === "pulse" ? interpolate(pulse, animationTime(time, pulsePeriod, pulse.length)) : 1;
      // Filter's 200% bbox limits halo AND outline, not the second fill text.
      ctx.save();
      ctx.beginPath();
      ctx.rect(
        (filterRegion.x - bounds.left) * scale,
        (filterRegion.y - bounds.top) * scale,
        filterRegion.w * scale,
        filterRegion.h * scale,
      );
      ctx.clip();
      for (const glow of glows) paintMask(glow, color, alpha);
      paintMask(stroke, mode === "pulse" ? color : strokeColor);
      ctx.restore();
      if (fillColor !== "none") paintMask(fill, fillColor);
    } else {
      paintMask(stroke, strokeColor);
      const period = (ink.right - ink.left) * scale;
      const start =
        (ink.left - bounds.left) * scale + (1 - 2 * ((time % flowPeriod) / flowPeriod)) * period;
      const gradient = m.tint.ctx.createLinearGradient(
        start - 2 * period,
        0,
        start + 3 * period,
        0,
      );
      // Repeated endpoint stops preserve SVG spreadMethod="repeat" seams.
      for (let i = 0; i < 5; i++)
        for (const stop of stops) gradient.addColorStop((i + stop.offset) / 5, stop.color);
      paintMask(fill, gradient);
    }
    m.painted = true;
  }
  const draw = (ctx: CanvasRenderingContext2D, time = performance.now()) => {
    const world = ctx.getTransform().multiply(transform);
    const resolution = Math.max(Math.hypot(world.a, world.b), Math.hypot(world.c, world.d));
    const count = 4 + radii.length;
    const scale = Math.min(
      resolution,
      4096 / Math.max(width, height),
      Math.sqrt(layerPixels / (width * height * count)),
    );
    if (!(scale > 0) || !Number.isFinite(scale)) return;
    const key = `${Math.ceil(width * scale)}:${Math.ceil(height * scale)}:${scale.toFixed(4)}`;
    if (masks && masks.key !== key) release();
    const current = masks ?? makeMasks(scale, key);
    if (!masks && retainedPixels + current.pixels <= globalPixels) {
      masks = current;
      retainedPixels += current.pixels;
    }
    try {
      let clock = clocks.get(clockKey);
      if (!clock || clock.mode !== mode) {
        clock = { mode, epoch: time };
        clocks.set(clockKey, clock);
      }
      frame(current, time - clock.epoch);
      ctx.save();
      ctx.transform(transform.a, transform.b, transform.c, transform.d, transform.e, transform.f);
      ctx.drawImage(
        current.output.canvas,
        bounds.left,
        bounds.top,
        current.output.canvas.width / current.scale,
        current.output.canvas.height / current.scale,
      );
      ctx.restore();
    } finally {
      if (current !== masks) disposeMasks(current);
    }
  };
  return {
    animated: mode !== "fixed",
    retainedAnimation: mode !== "fixed",
    draw,
    dispose: release,
  };
}
