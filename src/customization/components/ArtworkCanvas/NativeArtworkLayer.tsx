"use client";
import { useMemo, useState } from "react";
import { useShallow } from "zustand/react/shallow";
import { useArtworkMaterial2D } from "@/contexts/artwork-engine";
import type { IArtworkLayer, IEditorClipartReposition } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import type { Lighting, Finish } from "@pod/utils/artwork/material";
import { prepareNativeRepositionPaint } from "./native-image-paint";
import { useSceneLayer, useNativeScene } from "./NativeCanvasSurface";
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
  const nativeScene = useNativeScene();
  // Reprepare only material-bearing layers. This also invalidates their
  // composed raster cache without disturbing unrelated animation clocks.
  const material2D =
    useArtworkMaterial2D() &&
    layer.type === "text" &&
    (!!layer.tools.material || !!(hoverFinish && hoverFinish !== "none"));
  // The editor's authored left/top are a world translation, never a resource
  // or glyph-layout change. Keep a normalized immutable input and move only
  // its scene placement, including the cachedRect used by selection gestures.
  // Preview/capture use their original authored projection unchanged.
  const stableTools = useShallow((tools: IArtworkLayer["tools"]) => tools)(
    editor ? { ...layer.tools, left: 0, top: 0 } : layer.tools,
  );
  const stableLayer = useShallow((value: IArtworkLayer) => value)(
    editor ? { ...layer, tools: stableTools } : layer,
  );
  const stableRect = useShallow((value: BoundingRect | null | undefined) => value)(
    editor
      ? {
          left: 0,
          top: 0,
          width: cachedRect?.width ?? layer.tools.width,
          height: cachedRect?.height ?? layer.tools.height,
          angle: cachedRect?.angle ?? layer.tools.angle,
          originX: layer.tools.originX,
          originY: layer.tools.originY,
        }
      : cachedRect,
  );
  const prepared = useMemo(
    () =>
      describeNativeArtworkLayer(stableLayer, {
        editor,
        cachedRect: stableRect,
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
        canvasSession: nativeScene ? () => nativeScene.renderSession() : undefined,
      }),
    [
      stableLayer,
      editor,
      stableRect,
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
      nativeScene,
    ],
  );
  const x = editor ? (cachedRect?.left ?? layer.tools.left) : 0;
  const y = editor ? (cachedRect?.top ?? layer.tools.top) : 0;
  const spec = useMemo(
    () =>
      prepared &&
      (editor ? { ...prepared, paintKey: prepared, offset: { x, y }, active: isActive } : prepared),
    [prepared, editor, x, y, isActive],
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
