import { layerAffine } from "../core/affine.js";
import type { BaseLayer, ImageLayer } from "../core/scene.js";
import type { NativeMockupPerspective } from "../core/perspective.js";
import type { Position, Size } from "../core/types.js";
import { imagePlacement } from "./image.js";
import { PerspectivePainter } from "../webgpu/perspective.js";

/** Already available local raster frames, not asset URLs or serialized SVG.
 * Applications own loading, source frame subscriptions and business state. */
export interface CompositeOverlay {
  fill?: string;
  label?: {
    text: string;
    fontSize: number;
    color?: string;
    fontWeight?: number | string;
    fontFamily?: string;
  };
}
export interface CompositeLayer extends Pick<
  BaseLayer,
  | "x"
  | "y"
  | "width"
  | "height"
  | "rotation"
  | "opacity"
  | "visible"
  | "scaleX"
  | "scaleY"
  | "affine"
  | "pivot"
  | "skewX"
  | "skewY"
> {
  source?: CanvasImageSource;
  /** Optional stable ID for retaining local composition during editor gestures.
   * Canvas/video frames are cached only when the host also supplies a revision. */
  cacheKey?: string;
  sourceRevision?: number | string;
  /** Optional authored dimensions when source is a differently sized preview. */
  sourceSize?: Size;
  fit?: ImageLayer["fit"];
  crop?: Position;
  mask?: Position;
  perspective?: NativeMockupPerspective;
  overlay?: CompositeOverlay;
}
export type CompositeContext = CanvasRenderingContext2D | OffscreenCanvasRenderingContext2D;
export interface CompositeOptions {
  maxPixels?: number;
  maxDimension?: number;
  /** Optional cumulative projected-raster pixel cap for an entire capture. */
  maxTotalPixels?: number;
  /** An editor can keep showing the last valid flat local raster while dragging
   * an invalid transient quad. Export defaults to failing invalid geometry. */
  invalidPerspective?: "throw" | "flat";
  retainRasters?: boolean;
}
export function compositeSourceSize(source: CanvasImageSource): Size {
  if ("naturalWidth" in source) return { width: source.naturalWidth, height: source.naturalHeight };
  if ("videoWidth" in source) return { width: source.videoWidth, height: source.videoHeight };
  if ("displayWidth" in source) return { width: source.displayWidth, height: source.displayHeight };
  if ("width" in source && "height" in source) {
    const width = typeof source.width === "number" ? source.width : source.width.baseVal.value;
    const height = typeof source.height === "number" ? source.height : source.height.baseVal.value;
    return { width, height };
  }
  throw Error("Unsupported composite frame dimensions");
}
function clipRect(ctx: CompositeContext, r: Position) {
  ctx.beginPath();
  ctx.rect(r.left, r.top, r.width, r.height);
  ctx.clip();
}
function drawContent(ctx: CompositeContext, layer: CompositeLayer) {
  ctx.save();
  try {
    clipRect(ctx, { left: 0, top: 0, width: layer.width, height: layer.height });
    if (layer.mask) clipRect(ctx, layer.mask);
    if (layer.overlay?.fill) {
      ctx.fillStyle = layer.overlay.fill;
      ctx.fillRect(0, 0, layer.width, layer.height);
    }
    if (layer.source) {
      const actual = compositeSourceSize(layer.source);
      if (actual.width > 0 && actual.height > 0) {
        const logical = layer.sourceSize ?? actual;
        const { source: s, destination: d } = imagePlacement(
          logical,
          layer,
          layer.fit ?? "contain",
          layer.crop,
        );
        const rx = actual.width / logical.width,
          ry = actual.height / logical.height;
        ctx.drawImage(
          layer.source,
          s.left * rx,
          s.top * ry,
          s.width * rx,
          s.height * ry,
          d.left,
          d.top,
          d.width,
          d.height,
        );
      }
    }
    const label = layer.overlay?.label;
    if (label) {
      ctx.fillStyle = label.color ?? "#fff";
      ctx.font = `${label.fontWeight ?? 500} ${label.fontSize}px ${label.fontFamily ?? "sans-serif"}`;
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(label.text, layer.width / 2, layer.height / 2);
    }
  } finally {
    ctx.restore();
  }
}
/** Synchronous native composite painter. All supplied layers are ordered back
 * to front. The parent Canvas transform already represents scene/DPR and
 * clipping, and is restored after every layer. Scratch and projector remain
 * local to a single preview/editor/export, rather than global mutable GPU. */
export class CompositePainter {
  private local?: HTMLCanvasElement;
  private retained = new Map<
    string,
    {
      source?: CanvasImageSource;
      signature: string;
      canvas: HTMLCanvasElement;
      left: number;
      top: number;
      width: number;
      height: number;
      backend?: "webgpu" | "canvas2d";
    }
  >();
  private retainedPixels = 0;
  private release(id: string) {
    const old = this.retained.get(id);
    if (!old) return;
    this.retained.delete(id);
    this.retainedPixels -= old.canvas.width * old.canvas.height;
    old.canvas.width = old.canvas.height = 0;
  }
  private clearRetained() {
    for (const key of this.retained.keys()) this.release(key);
  }
  private retain(
    id: string,
    source: CanvasImageSource | undefined,
    signature: string,
    raster: { canvas: HTMLCanvasElement; left: number; top: number; width: number; height: number },
    backend?: "webgpu" | "canvas2d",
  ) {
    const pixels = raster.canvas.width * raster.canvas.height;
    if (pixels > 12_000_000) return;
    this.release(id);
    // Evict before copying the reusable projector/scratch frame.
    for (const key of this.retained.keys()) {
      if (this.retainedPixels + pixels <= 12_000_000 && this.retained.size < 24) break;
      this.release(key);
    }
    const canvas = this.owner.createElement("canvas");
    canvas.width = raster.canvas.width;
    canvas.height = raster.canvas.height;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.drawImage(raster.canvas, 0, 0);
    this.retained.set(id, { ...raster, source, signature, canvas, backend });
    this.retainedPixels += pixels;
  }
  private perspective?: PerspectivePainter;
  private force2D = false;
  private disposed = false;
  lastBackend: "webgpu" | "canvas2d" | undefined;
  constructor(
    private readonly owner: Document = document,
    force2D = false,
  ) {
    this.force2D = force2D;
  }
  async prepareGPU() {
    if (this.disposed || this.force2D) return false;
    const ready = await (this.perspective ??= new PerspectivePainter(this.owner, this.force2D)).prepareGPU();
    if (ready && !this.disposed) this.clearRetained();
    return ready && !this.disposed;
  }
  setForce2D(value: boolean) {
    if (this.force2D === value) return;
    this.force2D = value;
    this.clearRetained();
    this.perspective?.setForce2D(value);
  }
  draw(ctx: CompositeContext, layers: readonly CompositeLayer[], options: CompositeOptions = {}) {
    if (this.disposed) throw Error("Composite painter disposed");
    const maxDimension = Math.min(12000, Math.max(1, options.maxDimension ?? 4096));
    const maxPixels = Math.min(40_000_000, Math.max(1, options.maxPixels ?? 4_000_000));
    let total = ctx.canvas.width * ctx.canvas.height;
    this.lastBackend = undefined;
    if (options.retainRasters) {
      const ids = new Set(
        layers.map((layer) => layer.cacheKey).filter((id): id is string => id !== undefined),
      );
      for (const id of this.retained.keys()) if (!ids.has(id)) this.release(id);
    } else if (this.retained.size) this.clearRetained();
    for (const layer of layers) {
      const opacity = Math.max(0, Math.min(1, layer.opacity ?? 1));
      if (layer.visible === false || !opacity || !(layer.width > 0 && layer.height > 0)) continue;
      if (![layer.x, layer.y, layer.width, layer.height, opacity].every(Number.isFinite))
        throw Error("Invalid composite layer");
      if (!layer.source && !layer.overlay) continue;
      ctx.save();
      try {
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = "high";
        ctx.globalAlpha *= opacity;
        ctx.transform(...layerAffine({ ...layer, id: "composite" }));
        const isolated =
          Boolean(layer.perspective) ||
          (opacity < 1 && Boolean(layer.overlay?.fill && (layer.source || layer.overlay.label)));
        if (!isolated) {
          drawContent(ctx, layer);
          continue;
        }
        const matrix = ctx.getTransform(),
          ratio = Math.min(
            Math.max(Math.hypot(matrix.a, matrix.b), Math.hypot(matrix.c, matrix.d)),
            maxDimension / Math.max(layer.width, layer.height),
            Math.sqrt(maxPixels / (layer.width * layer.height)),
          );
        if (!(ratio > 0) || !Number.isFinite(ratio)) throw Error("Invalid composite resolution");
        const lw = Math.max(1, Math.ceil(layer.width * ratio)),
          lh = Math.max(1, Math.ceil(layer.height * ratio));
        // A source frame is not automatically immutable: HTML Canvas and
        // video callers must provide an explicit revision to avoid stale art.
        const source = layer.source;
        const immutable =
          !source ||
          "naturalWidth" in source ||
          (typeof ImageBitmap !== "undefined" && source instanceof ImageBitmap);
        const cacheId =
          options.retainRasters && (immutable || layer.sourceRevision !== undefined)
            ? layer.cacheKey
            : undefined;
        const signature =
          cacheId === undefined
            ? ""
            : JSON.stringify([
                lw,
                lh,
                Math.round(ratio * 1e6) / 1e6,
                layer.width,
                layer.height,
                maxPixels,
                maxDimension,
                layer.fit,
                layer.crop,
                layer.mask,
                layer.perspective,
                layer.overlay,
                layer.sourceSize,
                source ? compositeSourceSize(source) : undefined,
                source && "currentSrc" in source ? source.currentSrc : undefined,
                layer.sourceRevision,
                this.force2D,
              ]);
        const cached = cacheId === undefined ? undefined : this.retained.get(cacheId);
        if (cached && cached.source === source && cached.signature === signature) {
          this.retained.delete(cacheId!);
          this.retained.set(cacheId!, cached);
          if (cached.backend) {
            this.lastBackend = cached.backend;
            total += cached.canvas.width * cached.canvas.height;
            if (options.maxTotalPixels !== undefined && total > options.maxTotalPixels)
              throw Error("Composite raster budget exceeded");
          }
          ctx.drawImage(cached.canvas, cached.left, cached.top, cached.width, cached.height);
          continue;
        }
        if (cacheId !== undefined) this.release(cacheId);
        const local = (this.local ??= this.owner.createElement("canvas"));
        if (local.width !== lw) local.width = lw;
        if (local.height !== lh) local.height = lh;
        const target = local.getContext("2d");
        if (!target) throw Error("Composite scratch unavailable");
        target.resetTransform();
        target.imageSmoothingEnabled = true;
        target.imageSmoothingQuality = "high";
        target.clearRect(0, 0, lw, lh);
        target.setTransform(lw / layer.width, 0, 0, lh / layer.height, 0, 0);
        drawContent(target, layer);
        if (layer.perspective) {
          let raster;
          try {
            raster = (this.perspective ??= new PerspectivePainter(this.owner, this.force2D)).draw(
              local,
              layer.perspective,
              layer.width,
              layer.height,
              ratio,
              { maxPixels, maxDimension },
            );
          } catch (error) {
            if (options.invalidPerspective !== "flat") throw error;
            ctx.drawImage(local, 0, 0, layer.width, layer.height);
            continue;
          }
          this.lastBackend = this.perspective.lastBackend;
          total += raster.canvas.width * raster.canvas.height;
          if (options.maxTotalPixels !== undefined && total > options.maxTotalPixels)
            throw Error("Composite raster budget exceeded");
          if (cacheId !== undefined)
            this.retain(cacheId, source, signature, raster, this.lastBackend);
          ctx.drawImage(raster.canvas, raster.left, raster.top, raster.width, raster.height);
        } else {
          if (cacheId !== undefined)
            this.retain(cacheId, source, signature, {
              canvas: local,
              left: 0,
              top: 0,
              width: layer.width,
              height: layer.height,
            });
          ctx.drawImage(local, 0, 0, layer.width, layer.height);
        }
      } finally {
        ctx.restore();
      }
    }
  }
  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    this.clearRetained();
    if (this.local) this.local.width = this.local.height = 0;
    this.local = undefined;
    this.perspective?.dispose();
    this.perspective = undefined;
  }
}
