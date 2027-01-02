"use no memo";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useCampaignComputedContext } from "./campaign-source";
import { useMemoizedFn } from "ahooks";
import {
  getAlignmentBounds,
  snapAlignment,
  type AlignmentBounds,
  layerBounds,
} from "render-lattice/core";
import { EditorGrid, SmartGuideLines } from "@pod/components/EditorWorkspace/EditorGridGuides";
import type { ICampaignLayer } from "@pod/types/campaign";
import type { BoundingRect } from "@pod/types/common";
import { modelControlLayer } from "./model-control-paint";
import { resizeModelPerspective } from "./model-layer-presentation";
export function modelBounds(layer: ICampaignLayer, rect = layer.rect): AlignmentBounds {
  if (!layer.perspective_enabled || !layer.perspective_transform) return getAlignmentBounds(rect);
  const bounds = layerBounds(
    modelControlLayer(rect, resizeModelPerspective(layer.perspective_transform, layer.rect, rect)),
  );
  // Snap math consumes extents, not a separate independently rotated quad.
  return {
    left: bounds.left,
    right: bounds.left + bounds.width,
    top: bounds.top,
    bottom: bounds.top + bounds.height,
  };
}
export function useModelSmartGuides(layer: ICampaignLayer) {
  const context = useMockupEditorContext().value,
    { imageSize } = useCampaignComputedContext();
  return useMemoizedFn((rect: BoundingRect) => {
    const store = useCachedLayerStore.getState();
    if (!context.smartGuides) {
      store.setGuides([]);
      return rect;
    }
    const targets = [
      { left: 0, top: 0, right: imageSize.width, bottom: imageSize.height },
      ...context.layers
        .filter((l) => l.id !== layer.id && l.visible && (l.opacity ?? 1) > 0)
        .map((l) => modelBounds(l)),
    ];
    const { delta, guides } = snapAlignment(modelBounds(layer, rect), targets, context.zoom);
    store.setGuides(guides);
    return { ...rect, left: rect.left + delta.x, top: rect.top + delta.y };
  });
}
export function ModelGridGuides() {
  const context = useMockupEditorContext().value,
    { imageSize } = useCampaignComputedContext(),
    guides = useCachedLayerStore((s) => s.guides);
  return (
    <svg
      aria-hidden="true"
      viewBox={`0 0 ${imageSize.width} ${imageSize.height}`}
      width="100%"
      height="100%"
      style={{ position: "absolute", top: 0, left: 0, zIndex: 997, pointerEvents: "none" }}
    >
      {context.showGrid && <EditorGrid size={imageSize} zoom={context.zoom} />}
      <SmartGuideLines guides={guides} enabled={context.smartGuides} />
    </svg>
  );
}
