import { resolveShadow } from "../core/shadow.js";
import { BrowserFontResources } from "../browser/fonts.js";
import { layerAffine } from "../core/affine.js";
import { validateScene, type Layer, type Shadow } from "../core/scene.js";
import type {
  CaptureOptions,
  CaptureResult,
  Renderer,
  RenderRequest,
  RenderTarget,
} from "../core/renderer.js";
import {
  CanvasRasterCache,
  DecodedImageCache,
  getContext,
  newCanvas,
  resolution,
  withScratch,
  withScratchSync,
  type CanvasPaintEnvironment,
} from "./environment.js";
import { prepareImagePaint, paintMaskedSync } from "./image.js";
import { prepareShapePaint } from "./shape.js";
import { prepareTextPaint } from "./text.js";

import { drawPerspective } from "./perspective.js";
import { PerspectivePainter } from "../webgpu/perspective.js";
import { MaterialRenderer } from "../webgpu/material.js";

export interface PreparedLayer {
  readonly animated: boolean;
  readonly retainedAnimation: boolean;
  readonly effects?: ReadonlySet<"webgpu"|"canvas2d">;
  draw(ctx: CanvasRenderingContext2D, time?: number): void;
  dispose(): void;
}
export interface CanvasRendererOptions {
  /** Compare the native CPU material and perspective paths without changing scene data. */
  force2D?: boolean;
  imageCachePixels?: number;
  imageCacheEntries?: number;
  rasterCachePixels?: number;
  rasterCacheEntries?: number;
}
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
function place(ctx: CanvasRenderingContext2D, layer: Layer): void {
  ctx.transform(...layerAffine(layer));
}
function finite(v: number, label: string) {
  if (!Number.isFinite(v)) throw Error("Invalid " + label);
  return v;
}
function abort(): never {
  throw new DOMException("Rendering was cancelled", "AbortError");
}
function outputSize(width: number, height: number, ratio: number) {
  const w = Math.round(finite(width, "output width") * finite(ratio, "pixel ratio"));
  const h = Math.round(finite(height, "output height") * ratio);
  if (w <= 0 || h <= 0 || w > 16384 || h > 16384 || w * h > 64_000_000)
    throw Error("Requested output exceeds Canvas raster limits");
  return { width: w, height: h };
}
function cssColor(color: string, opacity: number) {
  if (opacity === 1) return color;
  const temp = newCanvas(1, 1),
    ctx = getContext(temp);
  ctx.fillStyle = color;
  ctx.globalAlpha = opacity;
  ctx.fillRect(0, 0, 1, 1);
  const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
  temp.width = temp.height = 0;
  return `rgba(${r},${g},${b},${(a ?? 0) / 255})`;
}
function applyShadow(
  ctx: CanvasRenderingContext2D,
  shadow: Shadow,
  parent: DOMMatrix,
  env: CanvasPaintEnvironment,
) {
  const { dx, dy, opacity, blur } = resolveShadow(shadow, env.request.scene.lighting);
  ctx.shadowColor = cssColor(shadow.color, opacity);
  ctx.shadowBlur = blur * Math.sqrt(Math.abs(parent.a * parent.d - parent.b * parent.c));
  ctx.shadowOffsetX = parent.a * dx + parent.c * dy;
  ctx.shadowOffsetY = parent.b * dx + parent.d * dy;
}

/** A Canvas renderer owns its GPU contexts and decoded images. It performs
 * author-data-to-Canvas painting only, with no markup intermediary or hidden DOM. */
export class CanvasRenderer implements Renderer {
  readonly id = "canvas";
  private readonly images: DecodedImageCache;
  private readonly fonts = new BrowserFontResources();
  private readonly rasters: CanvasRasterCache;
  private readonly materialRenderer = new MaterialRenderer();
  private readonly perspectiveRenderer = new PerspectivePainter();
  private readonly latest = new WeakMap<HTMLCanvasElement, number>();
  private readonly effects = new WeakMap<HTMLCanvasElement, ReadonlySet<"webgpu" | "canvas2d">>();
  /** Shader-capable operations actually painted in the last committed frame of this surface. */
  effectBackends(canvas: HTMLCanvasElement) {
    return [...(this.effects.get(canvas) ?? [])];
  }
  recordEffects(canvas: HTMLCanvasElement, commands: readonly PreparedLayer[]) {
    const effects = new Set<"webgpu"|"canvas2d">();
    for(const command of commands)for(const effect of command.effects??[])effects.add(effect);
    this.effects.set(canvas,effects);
  }
  private epoch = 0;
  private disposed = false;
  private readonly force2D: boolean;
  constructor(options: CanvasRendererOptions = {}) {
    this.images = new DecodedImageCache(options.imageCachePixels, options.imageCacheEntries);
    this.rasters = new CanvasRasterCache(options.rasterCachePixels, options.rasterCacheEntries);
    this.force2D = options.force2D ?? false;
  }
  private environment(request: RenderRequest, current: () => boolean): CanvasPaintEnvironment {
    const resolved = new Map<string, Promise<HTMLImageElement>>();
    const check = () => {
      if (this.disposed || request.signal?.aborted || !current()) abort();
    };
    return {
      request,
      assets: request.assets,
      fonts: this.fonts,
      effects: new Set(),
      time: request.time ?? 0,
      pixelRatio: request.pixelRatio ?? 1,
      signal:
        typeof AbortSignal !== "undefined" && request.signal instanceof AbortSignal
          ? request.signal
          : undefined,
      materialRenderer: this.materialRenderer,
      rasterCache: this.rasters,
      force2D: this.force2D,
      check,
      image: (id: string) => {
        check();
        let p = resolved.get(id);
        if (!p) {
          p = request.assets
            .resolve(id)
            .then(async (source) => {
              check();
              if (!source?.url) throw Error("Empty URL for asset " + id);
              const image = await this.images.load(source.url);
              check();
              return image;
            })
            .catch((e) => {
              if ((e as Error)?.name === "AbortError") throw e;
              throw new Error("Unable to load asset " + id, { cause: e });
            });
          resolved.set(id, p);
        }
        return p;
      },
    };
  }
  private async compileLayer(layer: Layer, env: CanvasPaintEnvironment): Promise<PreparedLayer> {
    try {
      return await this.compileLayerInternal(layer, env);
    } catch (error) {
      if ((error as Error)?.name === "AbortError") throw error;
      throw Error("Could not paint layer " + layer.id, { cause: error });
    }
  }
  private async compileLayerInternal(
    layer: Layer,
    env: CanvasPaintEnvironment,
  ): Promise<PreparedLayer> {
    env.check();
    if (layer.visible === false || layer.opacity === 0)
      return { animated: false, retainedAnimation: false, draw() {}, dispose() {} };
    if (!env.force2D && (layer.perspective || ("material" in layer && layer.material))) {
      await Promise.all([
        "material" in layer && layer.material ? this.materialRenderer.prepareGPU() : undefined,
        layer.perspective ? this.perspectiveRenderer.prepareGPU() : undefined,
      ]);
      env.check();
    }
    let content: (ctx: CanvasRenderingContext2D, time: number) => void;
    let animated = false,
      children: PreparedLayer[] = [];
    switch (layer.type) {
      case "shape":
        content = await prepareShapePaint(layer,env);
        break;
      case "image":
        content = await prepareImagePaint(layer, env);
        break;
      case "text":
        content = await prepareTextPaint(layer, env);
        animated = !!layer.neon && (layer.neon.mode ?? "static") !== "static";
        break;
      case "group": {
        // All resource decoding is complete before a caller receives the command.
        children = await Promise.all(layer.layers.map((child) => this.compileLayer(child, env)));
        animated = children.some((child) => child.animated);
        const mask = layer.mask;
        const maskImage = mask?.assetId ? await env.image(mask.assetId) : null;
        const drawChildren = (ctx: CanvasRenderingContext2D, time: number) => {
          for (const child of children) child.draw(ctx, time);
        };
        content = mask
          ? (ctx, time) =>
              paintMaskedSync(
                ctx,
                layer,
                mask,
                env,
                (target) => drawChildren(target, time),
                maskImage,
              )
          : drawChildren;
        break;
      }
      default:
        throw Error("Unsupported layer type");
    }
    let disposed = false;
    const placed = (ctx: CanvasRenderingContext2D, time: number) => {
      ctx.save();
      try {
        place(ctx, layer);
        if (layer.perspective) {
          const transform = ctx.getTransform(),
            ratio = Math.max(
              1,
              Math.hypot(transform.a, transform.b),
              Math.hypot(transform.c, transform.d),
            );
          const raster = resolution(layer.width, layer.height, ratio);
          withScratchSync(raster.width, raster.height, (canvas, local) => {
            local.scale(raster.width / layer.width, raster.height / layer.height);
            content(local, time);
            env.check();
            drawPerspective(ctx, canvas, layer.perspective!, layer.width, layer.height, {
              pixelRatio: ratio,
              signal: env.signal,
              force2D: env.force2D,
              renderer: this.perspectiveRenderer,
            });
            if (this.perspectiveRenderer.lastBackend)
              env.effects?.add(this.perspectiveRenderer.lastBackend);
          });
        } else content(ctx, time);
      } finally {
        ctx.restore();
      }
    };
    const draw = (ctx: CanvasRenderingContext2D, time = env.request.time ?? 0) => {
      if (disposed || layer.visible === false || layer.opacity === 0) return;
      env.check();
      env.time = time;
      const opacity = clamp(finite(layer.opacity ?? 1, "layer opacity"), 0, 1);
      if (!opacity) return;
      try {
        if (!layer.shadow && opacity === 1) {
          placed(ctx, time);
          return;
        }
        // Full host scratch deliberately includes child overflow, rotated shadow
        // and transparent alpha outside the nominal layer's rectangle.
        const parent = ctx.getTransform();
        withScratchSync(ctx.canvas.width, ctx.canvas.height, (buffer, scratch) => {
          scratch.setTransform(parent);
          placed(scratch, time);
          env.check();
          ctx.save();
          try {
            ctx.resetTransform();
            ctx.globalAlpha *= opacity;
            if (layer.shadow) applyShadow(ctx, layer.shadow, parent, env);
            ctx.drawImage(buffer, 0, 0);
          } finally {
            ctx.restore();
          }
        });
      } catch (error) {
        if ((error as Error)?.name === "AbortError") throw error;
        throw Error("Could not paint layer " + layer.id, { cause: error });
      }
    };
    return {
      animated,
      retainedAnimation: animated,
      effects: env.effects,
      draw,
      dispose() {
        disposed = true;
        for (const child of children) child.dispose();
        children = [];
      },
    };
  }
  /** Prepare one independently retained layer. The host owns frame clearing,
   * DPR/viewport transforms and scheduling. draw never awaits or clears the host. */
  async prepareLayer(layer: Layer, request: RenderRequest): Promise<PreparedLayer> {
    const env = this.environment(request, () => true);
    return this.compileLayer(layer, env);
  }
  private async draw(
    canvas: HTMLCanvasElement,
    request: RenderRequest,
    env: CanvasPaintEnvironment,
  ): Promise<void> {
    validateScene(request.scene);
    env.check();
    const ctx = getContext(canvas);
    ctx.scale(canvas.width / request.scene.width, canvas.height / request.scene.height);
    if (request.scene.background) {
      ctx.fillStyle = request.scene.background;
      ctx.fillRect(0, 0, request.scene.width, request.scene.height);
    }
    const commands = await Promise.all(
      request.scene.layers.map((layer) => this.compileLayer(layer, env)),
    );
    try {
      for (const command of commands) command.draw(ctx, request.time ?? 0);
      env.check();
    } finally {
      for (const command of commands) command.dispose();
    }
  }
  async render(target: RenderTarget, request: RenderRequest): Promise<void> {
    if (this.disposed) throw Error("Renderer is disposed");
    if (!(target.surface instanceof HTMLCanvasElement))
      throw Error("Canvas renderer requires an HTMLCanvasElement");
    const canvas = target.surface;
    const size = outputSize(target.width, target.height, request.pixelRatio ?? 1);
    const job = ++this.epoch;
    this.latest.set(canvas, job);
    const env = this.environment(request, () => this.latest.get(canvas) === job);
    // Paint to a leased scratch surface and commit atomically. An incomplete
    // or superseded async render never erases the last successfully drawn frame.
    await withScratch(size.width, size.height, async (stage) => {
      await this.draw(stage, request, env);
      env.check();
      if (canvas.width !== size.width) canvas.width = size.width;
      if (canvas.height !== size.height) canvas.height = size.height;
      const ctx = getContext(canvas);
      // The supplied canvas is the renderer output, not a partially clipped drawing context.
      if (typeof ctx.reset === "function") ctx.reset();
      else canvas.width = size.width;
      ctx.save();
      try {
        ctx.resetTransform();
        ctx.globalAlpha = 1;
        ctx.globalCompositeOperation = "copy";
        ctx.drawImage(stage, 0, 0);
        if (env.effects) this.effects.set(canvas, env.effects);
      } finally {
        ctx.restore();
      }
    });
  }
  async capture(request: RenderRequest, options: CaptureOptions = {}): Promise<CaptureResult> {
    if (this.disposed) throw Error("Renderer is disposed");
    const pixelRatio = options.pixelRatio ?? request.pixelRatio ?? 1;
    const size = outputSize(request.scene.width, request.scene.height, pixelRatio);
    const merged = { ...request, pixelRatio, time: options.time ?? request.time };
    const env = this.environment(merged, () => true);
    return withScratch(size.width, size.height, async (canvas) => {
      await this.draw(canvas, merged, env);
      env.check();
      const mime = options.mime ?? "image/png";
      const blob = await new Promise<Blob>((resolve, reject) => {
        try {
          canvas.toBlob(
            (b) => (b ? resolve(b) : reject(Error("Canvas capture failed"))),
            mime,
            options.quality,
          );
        } catch (error) {
          reject(error);
        }
      });
      env.check();
      if (blob.type !== mime) throw Error("Canvas encoder does not support " + mime);
      return { ...size, mime: blob.type, bytes: new Uint8Array(await blob.arrayBuffer()) };
    });
  }
  /** Diagnostics for performance profiling; no scene/business data exposed. */
  rasterCacheMetrics() {
    return this.rasters.metrics();
  }
  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.images.dispose();
    this.fonts.dispose();
    this.rasters.dispose();
    this.materialRenderer.dispose();
    this.perspectiveRenderer.dispose();
  }
}
export function createCanvasRenderer(options: CanvasRendererOptions = {}): CanvasRenderer {
  return new CanvasRenderer(options);
}
