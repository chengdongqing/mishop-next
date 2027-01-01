import type { IArtworkLayer, IEditorClipartReposition } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import type { LayerPaint } from "./paint";
import { createCanvasRenderer, paintShape } from "render-lattice/canvas";
import type { SceneDocument } from "render-lattice/core";
import { toMishopColorLayer } from "@pod/rendering/mishop-adapter/geometry";
import { MishopAssetProvider, toMishopImageScene } from "@pod/rendering/mishop-adapter/scene";
import {
  describeNativeImage,
  type NativeImageOptions,
  type NativeImageScene,
} from "@pod/rendering/mishop-adapter/image-scene";
export {
  describeNativeImage,
  type NativeImageOptions,
  type NativeImageScene,
} from "@pod/rendering/mishop-adapter/image-scene";
type ImageLoader = (url: string) => Promise<HTMLImageElement>;

const empty = (): LayerPaint => ({ draw() {}, animated: false });
/** Old descriptor API is mapped to generic images/groups; all pixel work
 * and alpha composition belongs to RenderLattice. */
export async function prepareImageScene(
  descriptor: NativeImageScene,
  loadImage?: ImageLoader,
): Promise<LayerPaint> {
  const assets = new MishopAssetProvider(loadImage);
  const layer = await toMishopImageScene(
    { id: 0, title: "Image", visible: true, selectable: true } as IArtworkLayer,
    descriptor,
    assets,
  );
  const scene: SceneDocument = {
    width: Math.max(1, layer.width),
    height: Math.max(1, layer.height),
    layers: [layer],
  };
  const renderer = createCanvasRenderer();
  try {
    const paint = await renderer.prepareLayer(layer, { scene, assets });
    return {
      animated: paint.animated,
      draw: paint.draw,
      dispose() {
        paint.dispose();
        renderer.dispose();
      },
    };
  } catch (e) {
    renderer.dispose();
    throw e;
  }
}
export async function prepareNativeImagePaint(
  layer: IArtworkLayer,
  options: NativeImageOptions = {},
): Promise<LayerPaint> {
  const descriptor = describeNativeImage(layer, options);
  return descriptor ? prepareImageScene(descriptor, options.loadImage) : empty();
}
export function prepareNativeColorPaint(
  layer: IArtworkLayer,
  options: Pick<NativeImageOptions, "mode" | "cachedRect" | "zoom"> = {},
): LayerPaint {
  const neutral = toMishopColorLayer(
    layer,
    options.mode === "editor",
    options.cachedRect,
    options.zoom,
  );
  return {
    animated: false,
    draw(ctx) {
      if (!neutral) return;
      ctx.save();
      ctx.translate(neutral.x + neutral.width / 2, neutral.y + neutral.height / 2);
      ctx.rotate(((neutral.rotation ?? 0) * Math.PI) / 180);
      ctx.translate(-neutral.width / 2, -neutral.height / 2);
      paintShape(ctx, neutral);
      ctx.restore();
    },
  };
}

export async function prepareNativeRepositionPaint(
  reposition: IEditorClipartReposition,
  cachedRect: BoundingRect | null,
  zoom = 1,
  loadImage?: ImageLoader,
): Promise<LayerPaint> {
  if (!cachedRect || !reposition.clipartUrl) return empty();
  const width = cachedRect.width * zoom;
  const height = cachedRect.height * zoom;
  const rect = {
    width,
    height,
    left: cachedRect.left * zoom - (cachedRect.originX === "center" ? width / 2 : 0),
    top: cachedRect.top * zoom - (cachedRect.originY === "center" ? height / 2 : 0),
    angle: cachedRect.angle,
  };
  return prepareImageScene(
    {
      rect,
      scaleX: 1,
      scaleY: 1,
      opacity: 1,
      items: [{ url: reposition.clipartUrl, x: 0, y: 0, width, height }],
    },
    loadImage,
  );
}
