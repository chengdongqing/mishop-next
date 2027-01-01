import type { AssetProvider, SceneDocument } from "./scene.js";
import type { FontProvider } from "./fonts.js";
import type { Size } from "./types.js";

/** No DOM dependency: each renderer validates its own platform surface. */
export interface RenderTarget extends Size {
  surface: unknown;
}
export interface Cancellation {
  readonly aborted: boolean;
}
export interface RenderRequest {
  scene: SceneDocument;
  assets: AssetProvider;
  /** Caller-provided font resources, independent of image asset storage. */
  fonts?: FontProvider;
  /** Animation clock in milliseconds. */ time?: number;
  pixelRatio?: number;
  signal?: Cancellation;
}
export interface CaptureOptions {
  mime?: "image/png" | "image/jpeg" | "image/webp";
  quality?: number;
  pixelRatio?: number;
  time?: number;
}
export interface CaptureResult extends Size {
  mime: string;
  bytes: Uint8Array;
}
export interface Renderer {
  readonly id: string;
  render(target: RenderTarget, request: RenderRequest): Promise<void>;
  capture(request: RenderRequest, options?: CaptureOptions): Promise<CaptureResult>;
  dispose?(): void;
}
export class RendererRegistry<Id extends string, T> {
  private readonly adapters = new Map<Id, T>();
  register(id: Id, adapter: T) {
    if (this.adapters.has(id)) throw Error(`Renderer adapter already registered: ${id}`);
    this.adapters.set(id, adapter);
  }
  resolve(id: Id): T {
    if (!this.adapters.has(id)) throw Error(`Renderer adapter unavailable: ${id}`);
    return this.adapters.get(id)!;
  }
  values(): readonly T[] {
    return Array.from(this.adapters.values());
  }
}
