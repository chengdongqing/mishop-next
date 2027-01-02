import { prepareTextureAtlas } from "material-lattice";
import { applyAffine } from "../core/affine.js";
import type { NeonInkBounds } from "../core/neon.js";
import type { TextLayer } from "../core/scene.js";
import type { CanvasPaintEnvironment } from "./environment.js";
import { withScratchSync } from "./environment.js";
import { fontReady } from "./text/metrics.js";
import { layoutText, type TextLayout } from "./text/layout.js";
import { drawTextLayout, type GlyphPaint } from "./text/draw.js";
import { layoutCurve, drawCurve, curveInkBounds, type CurveLayout } from "./text/curve.js";
import { paintNeon } from "./neon.js";
import { createMaterialPainter } from "./material.js";
export { layoutText } from "./text/layout.js";
export { layoutCurve, curveGeometry } from "./text/curve.js";
export type { TextLayout } from "./text/layout.js";

type Geometry = { paragraph?: TextLayout; curve?: CurveLayout; size: number };
const layouts = new Map<string, Geometry>();
export function prepareLayout(layer: TextLayer): Geometry {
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
    layer.placement,
    layer.inkTransform,
    layer.manualWrap,
    layer.paragraphInset,
    layer.paragraphVerticalInset,
    layer.paragraphAnchor,
    layer.paragraphFitTransform,
    layer.paragraphFitInset,
    layer.paragraphInsetPolicy,
    layer.direction,
    layer.wrap,
    layer.autoFit,
    layer.lineHeight,
    layer.letterSpacing,
    layer.curve,
    layer.runs,
    layer.fill,
    layer.strokeWidth,
  ]);
  const old = layouts.get(key);
  if (old) {
    layouts.delete(key);
    layouts.set(key, old);
    return old;
  }
  const curve = layer.curve ? layoutCurve(layer) : undefined,
    paragraph = curve ? undefined : layoutText(layer),
    geometry = { curve, paragraph, size: curve?.size ?? paragraph!.size };
  while (layouts.size >= 128) layouts.delete(layouts.keys().next().value!);
  layouts.set(key, geometry);
  return geometry;
}
export function textInkBounds(layer: TextLayer, geometry = prepareLayout(layer)): NeonInkBounds {
  const rect =
    geometry.paragraph?.bounds ??
    (geometry.curve
      ? curveInkBounds(layer, geometry.curve)
      : { left: 0, top: 0, right: 0, bottom: 0 });
  if (!layer.inkTransform) return rect;
  const points = [
    { x: rect.left, y: rect.top },
    { x: rect.right, y: rect.top },
    { x: rect.right, y: rect.bottom },
    { x: rect.left, y: rect.bottom },
  ].map((p) => applyAffine(layer.inkTransform!, p));
  return {
    left: Math.min(...points.map((p) => p.x)),
    right: Math.max(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    bottom: Math.max(...points.map((p) => p.y)),
  };
}
/** Local geometry is authored in the same top-left box as images and shapes;
 * Canvas renderer applies layer translation, rotation, perspective, opacity
 * and one grouped shadow around the complete result. */
export async function prepareTextPaint(
  layer: TextLayer,
  env: CanvasPaintEnvironment,
): Promise<(ctx: CanvasRenderingContext2D, time?: number) => void> {
  if (!layer.text) return () => {};
  layer = (await env.fonts?.resolve(layer, env.request))?.layer ?? layer;
  await fontReady(layer);
  env.check();
  const geometry = prepareLayout(layer);
  const glyphs = (target: CanvasRenderingContext2D, paint: GlyphPaint = {}) => {
    target.save();
    try {
      if (!geometry.curve && !layer.placement && (layer.wrap || layer.text.includes("\n"))) {
        target.beginPath();
        target.rect(0, 0, layer.width, layer.height);
        target.clip();
      }
      if (layer.inkTransform) target.transform(...layer.inkTransform);
      if (geometry.curve) drawCurve(target, layer, geometry.curve, paint);
      else drawTextLayout(target, layer, geometry.paragraph!, paint);
    } finally {
      target.restore();
    }
  };
  if (layer.neon) {
    const bounds = textInkBounds(layer, geometry);
    return (ctx, time = env.time) => {
      env.time = time;
      paintNeon(ctx, layer, env, glyphs, bounds);
    };
  }
  if (layer.material) {
    const atlas = await prepareTextureAtlas(
      layer.material.surface,
      env.image,
      document,
      Math.max(256, Math.min(1024, Math.max(layer.width, layer.height) * env.pixelRatio)),
    );
    env.check();
    const b = textInkBounds(layer, geometry);
    // Stroke is painted together with the glyph mask, so conservatively
    // include joins before mapping into native device-space shader tiles.
    const pad = Math.max(2, (layer.strokeWidth ?? 0) * 5 + 2);
    const draw = createMaterialPainter(
      (mask) => glyphs(mask, { fill: "#fff", stroke: "#000" }),
      {
        effect: layer.material,
        light: env.request.scene.lighting,
        size: geometry.size,
        force2D: env.force2D,
        renderer: env.materialRenderer,
        atlas,
      },
      layer.stroke ?? "#000",
      { x: 0, y: 0 },
      { left: b.left - pad, top: b.top - pad, right: b.right + pad, bottom: b.bottom + pad },
    );
    return (ctx) => {
      draw(ctx);
      if (env.materialRenderer.lastBackend) env.effects?.add(env.materialRenderer.lastBackend);
    };
  }
  if (!layer.texture) return (ctx) => glyphs(ctx);
  const image = await env.image(layer.texture.assetId);
  env.check();
  // Layout identity includes the resolved font and all authored glyph geometry.
  // Decoded source identity changes when a texture asset is replaced.
  const cachePrefix = [
    "text-texture",
    env.rasterCache.identity(geometry),
    env.rasterCache.identity(image),
    layer.texture,
  ];
  return (ctx) => {
    // Native glyph alpha composition. The optional authored texture destination
    // permits an anchor-based ink box outside the layer's nominal rectangle.
    const bounds = textInkBounds(layer, geometry);
    const rect =
      layer.texture!.rect ??
      (layer.placement
        ? {
            left: bounds.left,
            top: bounds.top,
            width: bounds.right - bounds.left,
            height: bounds.bottom - bounds.top,
          }
        : { left: 0, top: 0, width: layer.width, height: layer.height });
    if (!(rect.width > 0 && rect.height > 0)) return;
    const world = ctx.getTransform(),
      resolution = Math.max(1, Math.hypot(world.a, world.b), Math.hypot(world.c, world.d));
    const scale = Math.min(
      4,
      resolution,
      4096 / Math.max(rect.width, rect.height),
      Math.sqrt(4_000_000 / (rect.width * rect.height)),
    );
    if (!(scale > 0)) return;
    const w = Math.ceil(rect.width * scale),
      h = Math.ceil(rect.height * scale);
    glyphs(ctx, { strokeOnly: true });
    const key = JSON.stringify([...cachePrefix, rect, w, h, scale]);
    const retained = env.rasterCache.get(key);
    if (retained) {
      ctx.drawImage(retained, rect.left, rect.top, w / scale, h / scale);
      return;
    }
    withScratchSync(w, h, (surface, scratch) => {
      scratch.setTransform(scale, 0, 0, scale, -rect.left * scale, -rect.top * scale);
      glyphs(scratch, { fill: "#fff", fillOnly: true });
      scratch.globalCompositeOperation = "source-in";
      const fit = layer.texture!.fit ?? "cover",
        iw = image.naturalWidth,
        ih = image.naturalHeight;
      if (fit === "stretch") scratch.drawImage(image, rect.left, rect.top, rect.width, rect.height);
      else {
        const ratio =
          fit === "contain"
            ? Math.min(rect.width / iw, rect.height / ih)
            : Math.max(rect.width / iw, rect.height / ih);
        const dw = iw * ratio,
          dh = ih * ratio;
        scratch.drawImage(
          image,
          rect.left + (rect.width - dw) / 2,
          rect.top + (rect.height - dh) / 2,
          dw,
          dh,
        );
      }
      scratch.globalCompositeOperation = "source-over";
      env.rasterCache.store(key, surface);
      ctx.drawImage(surface, rect.left, rect.top, w / scale, h / scale);
    });
  };
}
export async function paintText(
  ctx: CanvasRenderingContext2D,
  layer: TextLayer,
  env: CanvasPaintEnvironment,
) {
  (await prepareTextPaint(layer, env))(ctx, env.time);
}
