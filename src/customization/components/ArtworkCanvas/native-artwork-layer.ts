import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import type { Lighting, Finish } from "@pod/utils/artwork/material";
import { prepareNativeTextPaint } from "./native-text-paint";
import { prepareNativeImagePaint, prepareNativeColorPaint } from "./native-image-paint";
import { describeCalendarScene, prepareCalendarPaint } from "./calendar-paint";
import { prepareNativeNeonPaint } from "./neon-paint";
import type { SceneLayer } from "./native-scene";
import { calculateTranslate } from "@pod/features/(admin)/artwork-editor/artwork-canvas/utils";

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
  }: NativeArtworkLayerOptions = {},
): SceneLayer | null {
  if (editor && !layer.visible) return null;
  if (
    layer.type === "image" &&
    isApplyRenderToCanvas &&
    layer.property.individuation_image?.renderToCanvas === false
  )
    return null;
  const mode = editor ? ("editor" as const) : ("preview" as const);
  const base = {
    id: layer.id,
    composited: !!(layer.tools.shadowEnabled || layer.tools.material || layer.type === "image"),
  };
  switch (layer.type) {
    case "image":
      return {
        ...base,
        prepare: () =>
          prepareNativeImagePaint(layer, {
            mode,
            layers,
            sharedLayer,
            cachedRect,
            light,
            borderedLayerId,
            loadImage,
          }),
      };
    case "color":
      return { ...base, prepare: () => prepareNativeColorPaint(layer, { mode, cachedRect }) };
    case "text":
    case "paragraph":
      return {
        ...base,
        prepare: () =>
          prepareNativeTextPaint(layer, {
            editor,
            cachedRect,
            light,
            hoverFinish,
            isActive,
            material2D,
            loadImage,
          }),
      };
    case "neon":
      return { ...base, prepare: () => prepareNativeNeonPaint(layer, { cachedRect, clockKey }) };
    case "calendar": {
      const tools = layer.tools;
      const { translateX, translateY } = editor
        ? calculateTranslate(layer, cachedRect ?? null, 1)
        : { translateX: tools.left, translateY: tools.top };
      return {
        ...base,
        prepare: () =>
          prepareCalendarPaint(
            describeCalendarScene(layer, {
              mode,
              property: (sharedLayer ?? layer).property,
              linkedCalendar,
              rect: cachedRect,
              left: translateX,
              top: translateY,
              angle: cachedRect?.angle ?? tools.angle,
              light,
            }),
            loadImage,
          ),
      };
    }
    default:
      return null;
  }
}
