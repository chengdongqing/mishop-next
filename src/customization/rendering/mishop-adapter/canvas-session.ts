import { createCanvasRenderer, type CanvasRenderer } from "render-lattice/canvas";
import type { SceneDocument } from "render-lattice/core";
import type { IArtworkLayer } from "@pod/types/artwork";
import type { LayerPaint } from "@pod/components/ArtworkCanvas/paint";
import { neonMode } from "@pod/layers/neon/spectrum";
import {
  MishopAssetProvider,
  projectMishopLayer,
  toSceneLighting,
  type MishopProjectionOptions,
} from "./scene";

/** A live surface or authored capture owns a library session. Per-layer
 * prepared commands share fonts, decoded images, static rasters and GPU
 * resources, while MiShop retains its viewport and frame-subscription policy. */
export class MishopCanvasSession {
  private normal?: CanvasRenderer;
  private cpu?: CanvasRenderer;
  get(force2D = false) {
    return force2D
      ? (this.cpu ??= createCanvasRenderer({ force2D: true }))
      : (this.normal ??= createCanvasRenderer());
  }
  dispose() {
    this.normal?.dispose();
    this.cpu?.dispose();
    this.normal = undefined;
    this.cpu = undefined;
  }
}
const animations = new WeakMap<object, { mode: ReturnType<typeof neonMode>; epoch: number }>();
export interface MishopCanvasProjectionOptions extends MishopProjectionOptions {
  material2D?: boolean;
  clockKey?: object;
  session?: MishopCanvasSession;
  signal?: AbortSignal;
  sceneSize?: { width: number; height: number };
}
export async function prepareMishopCanvasLayer(
  layer: IArtworkLayer,
  options: MishopCanvasProjectionOptions = {},
): Promise<LayerPaint> {
  const assets = new MishopAssetProvider(options.loadImage);
  const projected = await projectMishopLayer(layer, assets, options);
  if (projected.unsupported) throw Error(projected.unsupported);
  if (!projected.layer) return { animated: false, draw() {} };
  const geometry = projected.layer,
    scene: SceneDocument = {
      width: Math.max(1, options.sceneSize?.width ?? geometry.width),
      height: Math.max(1, options.sceneSize?.height ?? geometry.height),
      layers: [geometry],
      lighting: toSceneLighting(options.light),
    };
  const session = options.session ?? new MishopCanvasSession();
  const owned = !options.session;
  try {
    const paint = await session
      .get(!!options.material2D)
      .prepareLayer(geometry, { scene, assets, time: 0, signal: options.signal });
    const key = options.clockKey ?? layer,
      mode = neonMode(layer.property.neon?.colorCategory);
    return {
      animated: paint.animated,
      retainedAnimation: paint.retainedAnimation,
      draw(ctx, time = performance.now()) {
        let elapsed = 0;
        if (paint.animated) {
          let clock = animations.get(key);
          if (!clock || clock.mode !== mode) {
            clock = { mode, epoch: time };
            animations.set(key, clock);
          }
          elapsed = time - clock.epoch;
        }
        paint.draw(ctx, elapsed);
      },
      dispose() {
        paint.dispose();
        if (owned) session.dispose();
      },
    };
  } catch (error) {
    if (owned) session.dispose();
    throw error;
  }
}
