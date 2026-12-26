"use no memo";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useCampaignComputedContext } from "./campaign-source";
import { useMemoizedFn } from "ahooks";
import {
  getAlignmentBounds,
  snapAlignment,
  type AlignmentBounds,
} from "@pod/components/EditorWorkspace/smart-guide-geometry";
import {
  EditorGrid,
  SmartGuideLines,
  useGuideCleanup,
} from "@pod/components/EditorWorkspace/EditorGridGuides";
import type { ICampaignLayer } from "@pod/types/campaign";
import type { BoundingRect } from "@pod/types/common";
export function modelBounds(layer: ICampaignLayer, rect = layer.rect): AlignmentBounds {
  if (!layer.perspective_enabled || !layer.perspective_transform) return getAlignmentBounds(rect);
  const cx = rect.width / 2,
    cy = rect.height / 2,
    angle = (rect.angle * Math.PI) / 180;
  const points = Object.values(layer.perspective_transform).map((p) => ({
    x: rect.left + cx + (p.x - cx) * Math.cos(angle) - (p.y - cy) * Math.sin(angle),
    y: rect.top + cy + (p.x - cx) * Math.sin(angle) + (p.y - cy) * Math.cos(angle),
  }));
  return {
    left: Math.min(...points.map((p) => p.x)),
    right: Math.max(...points.map((p) => p.x)),
    top: Math.min(...points.map((p) => p.y)),
    bottom: Math.max(...points.map((p) => p.y)),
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
  const clear = useMemoizedFn(() => useCachedLayerStore.getState().setGuides([]));
  useGuideCleanup(clear, context.smartGuides);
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
