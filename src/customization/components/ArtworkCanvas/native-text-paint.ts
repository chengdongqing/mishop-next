import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import type { Finish, Lighting } from "@pod/utils/artwork/material";
import { prepareMishopCanvasLayer } from "@pod/rendering/mishop-adapter/canvas-session";
export type NativeTextOptions = {
  editor?: boolean;
  zoom?: number;
  cachedRect?: BoundingRect | null;
  light?: Lighting;
  hoverFinish?: Finish | "none" | null;
  material2D?: boolean;
  isActive?: boolean;
  loadImage?: (url: string) => Promise<HTMLImageElement>;
};

/** Historical helper kept as a thin API for callers and regression tests. */
export function prepareNativeTextPaint(layer: IArtworkLayer, options: NativeTextOptions = {}) {
  return prepareMishopCanvasLayer(layer, options);
}
