"use client";
import { useMemo, useState } from "react";
import { useArtworkMaterial2D } from "@/contexts/artwork-engine";
import type { IArtworkLayer, IEditorClipartReposition } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import type { Lighting, Finish } from "@pod/utils/artwork/material";
import { prepareNativeRepositionPaint } from "./native-image-paint";
import { useSceneLayer } from "./NativeCanvasSurface";
import type { SceneLayer } from "./native-scene";
import { describeNativeArtworkLayer } from "./native-artwork-layer";

export function NativeArtworkLayer({
  layer,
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
}: {
  layer: IArtworkLayer;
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
}) {
  // Stable token preserves native animation phase while a layer is edited.
  const [clockKey] = useState(() => ({}));
  // Reprepare only material-bearing layers. This also invalidates their
  // composed raster cache without disturbing unrelated animation clocks.
  const material2D =
    useArtworkMaterial2D() &&
    layer.type === "text" &&
    (!!layer.tools.material || !!(hoverFinish && hoverFinish !== "none"));
  const spec = useMemo(
    () =>
      describeNativeArtworkLayer(layer, {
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
      }),
    [
      layer,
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
    ],
  );
  useSceneLayer(spec);
  return null;
}

export function NativeRepositionLayer({
  reposition,
  cachedRect,
}: {
  reposition: IEditorClipartReposition;
  cachedRect: BoundingRect | null;
}) {
  const spec = useMemo<SceneLayer>(
    () => ({
      id: reposition.layerId,
      prepare: () => prepareNativeRepositionPaint(reposition, cachedRect, 1),
    }),
    [reposition, cachedRect],
  );
  useSceneLayer(spec);
  return null;
}
