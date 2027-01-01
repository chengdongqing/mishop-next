import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import { prepareMishopCanvasLayer } from "@pod/rendering/mishop-adapter/canvas-session";
export type NativeNeonOptions = {
  cachedRect?: BoundingRect | null;
  zoom?: number;
  clockKey?: object;
};

/** Legacy API shares the live Canvas layer command and its animation clock. */
export function prepareNativeNeonPaint(layer: IArtworkLayer, options: NativeNeonOptions = {}) {
  return prepareMishopCanvasLayer(layer, options);
}
