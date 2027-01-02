import type { ImageLayer, Mask } from "../core/scene.js";
import type { Position, Size } from "../core/types.js";
import type { CanvasPaintEnvironment } from "./environment.js";
import { resolution, withScratch, withScratchSync } from "./environment.js";
import { prepareTextureAtlas } from "material-lattice";
import { createMaterialPainter } from "./material.js";
import { shapePath } from "./shape.js";

export interface ImagePlacement {
  source: Position;
  destination: Position;
}
/** Valid source pixels are transformed into a local destination. The cover
 * crop is computed in source space; contain never stretches the content. */
export function imagePlacement(
  image: Size,
  frame: Size,
  fit: ImageLayer["fit"] = "cover",
  crop?: Position,
): ImagePlacement {
  if (
    ![image.width, image.height, frame.width, frame.height].every(
      (v) => Number.isFinite(v) && v > 0,
    )
  )
    throw Error("Invalid image/frame size");
  if (
    crop &&
    (![crop.left, crop.top, crop.width, crop.height].every(Number.isFinite) ||
      crop.width <= 0 ||
      crop.height <= 0)
  )
    throw Error("Invalid crop rectangle");
  const left = Math.max(0, crop?.left ?? 0),
    top = Math.max(0, crop?.top ?? 0);
  const right = Math.min(image.width, (crop?.left ?? 0) + (crop?.width ?? image.width));
  const bottom = Math.min(image.height, (crop?.top ?? 0) + (crop?.height ?? image.height));
  const source = { left, top, width: right - left, height: bottom - top };
  if (!(source.width > 0 && source.height > 0)) throw Error("Crop has no source image pixels");
  const destination = { left: 0, top: 0, width: frame.width, height: frame.height };
  if (fit === "cover") {
    const r = frame.width / frame.height;
    if (source.width / source.height > r) {
      const w = source.height * r;
      source.left += (source.width - w) / 2;
      source.width = w;
    } else {
      const h = source.width / r;
      source.top += (source.height - h) / 2;
      source.height = h;
    }
  } else if (fit === "contain") {
    const ratio = Math.min(frame.width / source.width, frame.height / source.height);
    destination.width = source.width * ratio;
    destination.height = source.height * ratio;
    destination.left = (frame.width - destination.width) / 2;
    destination.top = (frame.height - destination.height) / 2;
  } else if (fit !== "stretch") throw Error("Unsupported image fit: " + String(fit));
  return { source, destination };
}
/** Alpha mask isolated on a native scratch canvas. Inverted masks remove only
 * their covered region, normal masks retain only their rendered alpha. */
export async function paintMasked(
  ctx: CanvasRenderingContext2D,
  frame: Size,
  mask: Mask,
  env: CanvasPaintEnvironment,
  paint: (scratch: CanvasRenderingContext2D) => Promise<void> | void,
  cache?: { key: string; maskImage: HTMLImageElement | null },
): Promise<void> {
  const world = ctx.getTransform();
  const ratio = Math.max(Math.hypot(world.a, world.b), Math.hypot(world.c, world.d), 1);
  const raster = resolution(frame.width, frame.height, ratio);
  const key = cache ? JSON.stringify([cache.key, raster.width, raster.height]) : undefined;
  const retained = key ? env.rasterCache.get(key) : undefined;
  if (retained) {
    ctx.drawImage(retained, 0, 0, frame.width, frame.height);
    return;
  }
  await withScratch(raster.width, raster.height, async (buffer, target) => {
    target.scale(raster.width / frame.width, raster.height / frame.height);
    await paint(target);
    env.check();
    const rect = mask.rect ?? { left: 0, top: 0, width: frame.width, height: frame.height };
    if (
      ![rect.left, rect.top, rect.width, rect.height].every(Number.isFinite) ||
      !(rect.width > 0 && rect.height > 0)
    )
      throw Error("Invalid mask rectangle");
    const image = cache ? cache.maskImage : mask.assetId ? await env.image(mask.assetId) : null;
    await withScratch(raster.width, raster.height, (maskCanvas, maskCtx) => {
      maskCtx.scale(raster.width / frame.width, raster.height / frame.height);
      maskCtx.translate(rect.left, rect.top);
      if (image) maskCtx.drawImage(image, 0, 0, rect.width, rect.height);
      else {
        maskCtx.fillStyle = "#fff";
        maskCtx.fill(
          shapePath(mask.shape ?? (mask.path ? "path" : "rect"), rect.width, rect.height, mask),
        );
      }
      target.save();
      target.resetTransform();
      target.globalCompositeOperation = mask.invert ? "destination-out" : "destination-in";
      target.drawImage(maskCanvas, 0, 0);
      target.restore();
    });
    env.check();
    if (key) env.rasterCache.store(key, buffer);
    ctx.drawImage(buffer, 0, 0, frame.width, frame.height);
  });
}
export async function paintImage(
  ctx: CanvasRenderingContext2D,
  layer: ImageLayer,
  env: CanvasPaintEnvironment,
): Promise<void> {
  (await prepareImagePaint(layer, env))(ctx);
}

/** Resource preparation is async; every retained mask composition is synchronous. */
export function paintMaskedSync(
  ctx: CanvasRenderingContext2D,
  frame: Size,
  mask: Mask,
  env: CanvasPaintEnvironment,
  paint: (ctx: CanvasRenderingContext2D) => void,
  maskImage: HTMLImageElement | null,
  cacheKey?: string,
) {
  const world = ctx.getTransform();
  const ratio = Math.max(Math.hypot(world.a, world.b), Math.hypot(world.c, world.d), 1);
  const raster = resolution(frame.width, frame.height, ratio);
  const key = cacheKey ? JSON.stringify([cacheKey, raster.width, raster.height]) : undefined;
  const retained = key ? env.rasterCache.get(key) : undefined;
  if (retained) {
    ctx.drawImage(retained, 0, 0, frame.width, frame.height);
    return;
  }
  withScratchSync(raster.width, raster.height, (buffer, target) => {
    target.scale(raster.width / frame.width, raster.height / frame.height);
    paint(target);
    const rect = mask.rect ?? { left: 0, top: 0, width: frame.width, height: frame.height };
    if (
      ![rect.left, rect.top, rect.width, rect.height].every(Number.isFinite) ||
      !(rect.width > 0 && rect.height > 0)
    )
      throw Error("Invalid mask rectangle");
    withScratchSync(raster.width, raster.height, (maskCanvas, maskCtx) => {
      maskCtx.scale(raster.width / frame.width, raster.height / frame.height);
      maskCtx.translate(rect.left, rect.top);
      if (maskImage) maskCtx.drawImage(maskImage, 0, 0, rect.width, rect.height);
      else {
        maskCtx.fillStyle = "#fff";
        maskCtx.fill(
          shapePath(mask.shape ?? (mask.path ? "path" : "rect"), rect.width, rect.height, mask),
        );
      }
      target.save();
      target.resetTransform();
      target.globalCompositeOperation = mask.invert ? "destination-out" : "destination-in";
      target.drawImage(maskCanvas, 0, 0);
      target.restore();
    });
    if (key) env.rasterCache.store(key, buffer);
    ctx.drawImage(buffer, 0, 0, frame.width, frame.height);
  });
}
export async function prepareImagePaint(
  layer: ImageLayer,
  env: CanvasPaintEnvironment,
): Promise<(ctx: CanvasRenderingContext2D) => void> {
  const image = await env.image(layer.assetId);
  const maskImage = layer.mask?.assetId ? await env.image(layer.mask.assetId) : null;
  env.check();
  const { source: s, destination: d } = imagePlacement(
    { width: image.naturalWidth, height: image.naturalHeight },
    layer,
    layer.fit,
    layer.crop,
  );
  const draw = (target: CanvasRenderingContext2D) => {
    target.imageSmoothingEnabled = true;
    target.imageSmoothingQuality = "high";
    target.drawImage(image, s.left, s.top, s.width, s.height, d.left, d.top, d.width, d.height);
  };
  if (layer.material) {
    const atlas = await prepareTextureAtlas(
      layer.material.surface,
      env.image,
      document,
      Math.max(256, Math.min(1024, Math.max(layer.width, layer.height) * env.pixelRatio)),
    );
    const maskPaint = (ctx: CanvasRenderingContext2D) => {
      if (layer.mask) paintMaskedSync(ctx, layer, layer.mask, env, draw, maskImage);
      else draw(ctx);
      ctx.save();
      ctx.globalCompositeOperation = "source-in";
      ctx.fillStyle = "#fff";
      ctx.fillRect(0, 0, layer.width, layer.height);
      ctx.restore();
    };
    const paint = createMaterialPainter(
      maskPaint,
      {
        effect: layer.material,
        light: env.request.scene.lighting,
        size: Math.max(12, Math.min(layer.width, layer.height)),
        force2D: env.force2D,
        renderer: env.materialRenderer,
        atlas,
      },
      "#000",
      { x: 0, y: 0 },
      { left: 0, top: 0, right: layer.width, bottom: layer.height },
    );
    return (ctx) => {
      paint(ctx);
      if (env.materialRenderer.lastBackend) env.effects?.add(env.materialRenderer.lastBackend);
    };
  }
  if (!layer.mask) return draw;
  const mask = layer.mask,
    key = JSON.stringify([
      env.rasterCache.identity(image),
      maskImage ? env.rasterCache.identity(maskImage) : null,
      layer.width,
      layer.height,
      layer.crop,
      layer.fit,
      mask,
    ]);
  return (ctx) => paintMaskedSync(ctx, layer, mask, env, draw, maskImage, key);
}
