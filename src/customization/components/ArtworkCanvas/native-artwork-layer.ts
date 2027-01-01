import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import type { Lighting, Finish } from "@pod/utils/artwork/material";
import {
  prepareMishopCanvasLayer,
  type MishopCanvasSession,
} from "@pod/rendering/mishop-adapter/canvas-session";
import type { SceneLayer } from "./native-scene";

export interface NativeArtworkLayerOptions {
  editor?: boolean;
  cachedRect?: BoundingRect | null;
  light?: Lighting;
  hoverFinish?: Finish | "none" | null;
  isActive?: boolean;
  sharedLayer?: IArtworkLayer;
  linkedCalendar?: IArtworkLayer;
  layers?: IArtworkLayer[];
  borderedLayerId?: number;
  isApplyRenderToCanvas?: boolean;
  clockKey?: object;
  material2D?: boolean;
  loadImage?: (url: string) => Promise<HTMLImageElement>;
  canvasSession?: () => MishopCanvasSession;
  sceneSize?: { width: number; height: number };
}
export function describeNativeArtworkLayer(
  layer: IArtworkLayer,
  {
    editor = false,
    cachedRect,
    light,
    hoverFinish,
    isActive,
    sharedLayer,
    linkedCalendar,
    layers,
    borderedLayerId,
    isApplyRenderToCanvas,
    clockKey,
    material2D,
    loadImage,
    canvasSession,
    sceneSize,
  }: NativeArtworkLayerOptions = {},
): SceneLayer | null {
  if (editor && !layer.visible) return null;
  if (
    layer.type === "image" &&
    isApplyRenderToCanvas &&
    layer.property.individuation_image?.renderToCanvas === false
  )
    return null;
  if (!["image", "color", "text", "paragraph", "calendar", "neon"].includes(layer.type))
    return null;
  const base = {
    id: layer.id,
    composited: !!(
      layer.tools.shadowEnabled ||
      layer.tools.material ||
      layer.type === "image" ||
      ((layer.type === "text" || layer.type === "paragraph") &&
        (layer.type === "text" ? layer.property.base_text : layer.property.base_paragraph)
          ?.backgroundEnabled)
    ),
  };
  return {
    ...base,
    prepare: (signal) =>
      prepareMishopCanvasLayer(layer, {
        editor,
        cachedRect,
        light,
        hoverFinish,
        isActive,
        sharedLayer,
        linkedCalendar,
        layers,
        borderedLayerId,
        isApplyRenderToCanvas,
        clockKey,
        material2D,
        loadImage,
        session: canvasSession?.(),
        sceneSize,
        signal,
      }),
  };
}
