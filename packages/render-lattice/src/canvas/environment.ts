import type { BrowserFontResources } from "../browser/fonts.js";
import type { RenderRequest } from "../core/renderer.js";
import type { MaterialRenderer } from "../webgpu/material.js";
import type { AssetProvider } from "../core/scene.js";

export interface CanvasPaintEnvironment {
  request: RenderRequest;
  assets: AssetProvider;
  fonts?: BrowserFontResources;
  time: number;
  pixelRatio: number;
  signal?: AbortSignal;
  force2D: boolean;
  effects?: Set<"webgpu" | "canvas2d">;
  materialRenderer: MaterialRenderer;
  rasterCache: CanvasRasterCache;
  image(assetId: string): Promise<HTMLImageElement>;
  check(): void;
}

/** Decoded original assets can be shared by many independent cropped frames.
 * Cache URL rather than asset ID: replacing an ID's source does not show stale content. */
export class DecodedImageCache {
  private readonly entries = new Map<
    string,
    { promise: Promise<HTMLImageElement>; pixels: number }
  >();
  private disposed = false;
  constructor(
    private readonly maxPixels = 24_000_000,
    private readonly maxEntries = 96,
  ) {}
  load(url: string): Promise<HTMLImageElement> {
    if (this.disposed) throw Error("Image cache is disposed");
    const old = this.entries.get(url);
    if (old) {
      this.entries.delete(url);
      this.entries.set(url, old);
      return old.promise;
    }
    const image = new Image();
    // Cross-origin sources require authorization from the supplying server;
    // this avoids silently tainting the capture surface.
    if (
      /^https?:\/\//i.test(url) &&
      new URL(url, globalThis.location?.href).origin !== globalThis.location?.origin
    )
      image.crossOrigin = "anonymous";
    const entry = {
      pixels: 0,
      promise: Promise.resolve()
        .then(async () => {
          image.src = url;
          await image.decode();
          if (!(image.naturalWidth && image.naturalHeight)) throw Error("Empty decoded image");
          entry.pixels = image.naturalWidth * image.naturalHeight;
          this.trim();
          return image;
        })
        .catch((error: unknown) => {
          if (this.entries.get(url) === entry) this.entries.delete(url);
          throw new Error("Could not decode image asset", { cause: error });
        }),
    };
    this.entries.set(url, entry);
    this.trim();
    return entry.promise;
  }
  private trim() {
    let pixels = [...this.entries.values()].reduce((total, entry) => total + entry.pixels, 0);
    for (const [key, entry] of this.entries) {
      if (pixels <= this.maxPixels && this.entries.size <= this.maxEntries) break;
      if (!entry.pixels) continue;
      this.entries.delete(key);
      pixels -= entry.pixels;
    }
  }
  dispose() {
    this.disposed = true;
    this.entries.clear();
  }
}

/** Cache static layer-local pixels independently of position, rotation and
 * opacity. A changed decoded source, crop, mask or raster resolution gets a
 * distinct key; bounded LRU entries never retain an unbounded print canvas. */
export class CanvasRasterCache {
  private readonly entries = new Map<string, HTMLCanvasElement>();
  private readonly identities = new WeakMap<object, number>();
  private next = 0;
  private pixels = 0;
  private hits = 0;
  private misses = 0;
  private disposed = false;
  constructor(
    private readonly maxPixels = 12_000_000,
    private readonly maxEntries = 48,
  ) {}
  identity(value: object): number {
    let id = this.identities.get(value);
    if (id === undefined) {
      id = ++this.next;
      this.identities.set(value, id);
    }
    return id;
  }
  get(key: string): HTMLCanvasElement | undefined {
    const value = this.entries.get(key);
    if (!value) {
      this.misses++;
      return;
    }
    this.hits++;
    this.entries.delete(key);
    this.entries.set(key, value);
    return value;
  }
  store(key: string, source: HTMLCanvasElement): void {
    if (this.disposed || source.width * source.height > this.maxPixels || this.maxEntries <= 0)
      return;
    if (this.entries.has(key)) return;
    const copy = newCanvas(source.width, source.height);
    getContext(copy).drawImage(source, 0, 0);
    this.entries.set(key, copy);
    this.pixels += copy.width * copy.height;
    for (const [id, canvas] of this.entries) {
      if (this.pixels <= this.maxPixels && this.entries.size <= this.maxEntries) break;
      this.pixels -= canvas.width * canvas.height;
      this.entries.delete(id);
      canvas.width = canvas.height = 0;
    }
  }
  metrics() {
    return {
      hits: this.hits,
      misses: this.misses,
      entries: this.entries.size,
      pixels: this.pixels,
    };
  }
  dispose() {
    this.disposed = true;
    for (const canvas of this.entries.values()) canvas.width = canvas.height = 0;
    this.entries.clear();
    this.pixels = 0;
  }
}

const scratchPool: HTMLCanvasElement[] = [];
export function newCanvas(width: number, height: number): HTMLCanvasElement {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
export function getContext(canvas: HTMLCanvasElement): CanvasRenderingContext2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Canvas 2D context is unavailable");
  return ctx;
}
function resetScratch(canvas: HTMLCanvasElement, width: number, height: number) {
  if (canvas.width !== width) canvas.width = width;
  if (canvas.height !== height) canvas.height = height;
  let ctx = getContext(canvas);
  // reset() clears pixels, state stack, transforms and previous clips.
  if (typeof ctx.reset === "function") ctx.reset();
  else {
    canvas.width = width;
    ctx = getContext(canvas);
  }
  return ctx;
}
/** Bounded asynchronous leases: concurrent paints never share an active scratch surface. */
export async function withScratch<T>(
  width: number,
  height: number,
  work: (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => T | Promise<T>,
): Promise<T> {
  const idx = scratchPool.findIndex((c) => c.width === width && c.height === height);
  const canvas =
    idx >= 0 ? scratchPool.splice(idx, 1)[0]! : (scratchPool.pop() ?? newCanvas(width, height));
  // Reset state and pixels without reallocating a same-sized backing store.
  const ctx = resetScratch(canvas, width, height);
  try {
    return await work(canvas, ctx);
  } finally {
    const retained = scratchPool.reduce((sum, c) => sum + c.width * c.height, 0);
    if (scratchPool.length < 4 && retained + width * height <= 8_000_000) scratchPool.push(canvas);
    else {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
export function resolution(width: number, height: number, ratio: number) {
  if (!(
    Number.isFinite(width) &&
    Number.isFinite(height) &&
    width > 0 &&
    height > 0 &&
    ratio > 0 &&
    Number.isFinite(ratio)
  ))
    throw Error("Invalid raster dimensions");
  const r = Math.min(ratio, 8192 / Math.max(width, height), Math.sqrt(32_000_000 / width / height));
  return { width: Math.max(1, Math.round(width * r)), height: Math.max(1, Math.round(height * r)) };
}

/** Synchronous counterpart for retained commands; an active lease is never reused. */
export function withScratchSync<T>(
  width: number,
  height: number,
  work: (canvas: HTMLCanvasElement, ctx: CanvasRenderingContext2D) => T,
): T {
  const idx = scratchPool.findIndex((c) => c.width === width && c.height === height);
  const canvas =
    idx >= 0 ? scratchPool.splice(idx, 1)[0]! : (scratchPool.pop() ?? newCanvas(width, height));
  const ctx = resetScratch(canvas, width, height);
  try {
    return work(canvas, ctx);
  } finally {
    const retained = scratchPool.reduce((n, c) => n + c.width * c.height, 0);
    if (scratchPool.length < 4 && retained + width * height <= 8_000_000) scratchPool.push(canvas);
    else canvas.width = canvas.height = 0;
  }
}
