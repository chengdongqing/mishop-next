"use no memo";
import { CanvasContext } from "@pod/components/ArtworkCanvas/interaction";
import { ModelProjectionRegistration } from "../model-canvas-interaction";
import { MaskControl, PerspectiveControl, RectControl } from "@pod/components/Controls";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import { ICampaignLayer } from "@pod/types/campaign";
import { useContext, useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { useModelSmartGuides } from "../model-smart-guides";
import { normalizeMask } from "render-lattice/core";
import { createPerspectiveMatrix3D } from "@pod/utils/geometry";
import { resizeModelPerspective } from "../model-layer-presentation";

export default function LayerControl({ layer, zoom }: { layer: ICampaignLayer; zoom: number }) {
  const canvas = useContext(CanvasContext);
  const {
    cachedRect,
    setCachedRect,
    updateRect,
    cachedMask,
    setCachedMask,
    updateMask,
    cachedPerspective,
    setCachedPerspective,
    updatePerspective,
  } = useCachedLayerStore(
    useShallow(({ guides: _guides, setGuides: _setGuides, ...geometry }) => geometry),
  );
  const snap = useModelSmartGuides(layer);
  const {
    value: { currentLayerId },
    history,
  } = useMockupEditorContext();
  useEffect(() => {
    useCachedLayerStore.getState().setGuides([]);
  }, [currentLayerId]);

  if (layer.sample_editing) {
    const draft = layer.sample_editing,
      mask = normalizeMask(cachedMask ?? draft.mask, draft.rect);
    const onStart = () => setCachedMask({ ...draft.mask });
    const onEnd = () => {
      const next = useCachedLayerStore.getState().cachedMask;
      if (next && layer.sample_editing) layer.sample_editing.mask = normalizeMask(next, draft.rect);
      setCachedMask(null);
    };
    if (canvas)
      return (
        <ModelProjectionRegistration
          control={{
            mode: "mask",
            highlight: true,
            rect: draft.rect,
            mask,
            onStart,
            onEnd,
            onChange: updateMask,
          }}
        />
      );
    return (
      <MaskControl
        highlight
        zoom={zoom}
        containerRect={draft.rect}
        position={mask}
        onMouseDown={onStart}
        onMouseUp={onEnd}
        onChange={updateMask}
      />
    );
  }
  if (layer?.mask_editing) {
    const mask = normalizeMask(cachedMask || layer.mask_position, layer.rect);
    const perspective = layer.perspective_enabled ? layer.perspective_transform : undefined;
    const onStart = () => {
      history.beginGesture();
      setCachedMask(normalizeMask(layer.mask_position, layer.rect));
    };
    const onEnd = () => {
      layer.mask_position = normalizeMask(
        useCachedLayerStore.getState().cachedMask ?? layer.mask_position,
        layer.rect,
      );
      setCachedMask(null);
      history.endGesture();
    };
    if (canvas)
      return (
        <ModelProjectionRegistration
          control={{
            mode: "mask",
            rect: layer.rect,
            mask,
            perspective,
            onStart,
            onEnd,
            onChange: updateMask,
          }}
        />
      );
    return (
      <MaskControl
        zoom={zoom}
        perspective={perspective}
        matrix3d={
          perspective
            ? createPerspectiveMatrix3D(
                layer.rect.width * zoom,
                layer.rect.height * zoom,
                perspective,
                zoom,
              )
            : undefined
        }
        position={mask}
        containerRect={layer.rect}
        onMouseDown={onStart}
        onMouseUp={onEnd}
        onChange={updateMask}
      />
    );
  } else if (layer.perspective_editing) {
    const perspective = cachedPerspective || layer.perspective_transform!;
    const onStart = () => {
      history.beginGesture();
      if (layer.perspective_transform) setCachedPerspective({ ...layer.perspective_transform });
    };
    const onEnd = () => {
      Object.assign(layer.perspective_transform!, useCachedLayerStore.getState().cachedPerspective);
      setCachedPerspective(null);
      history.endGesture();
    };
    if (canvas)
      return (
        <ModelProjectionRegistration
          control={{
            mode: "perspective",
            rect: layer.rect,
            perspective,
            onStart,
            onEnd,
            onChange: updatePerspective,
          }}
        />
      );
    return (
      <PerspectiveControl
        zoom={zoom}
        transform={perspective}
        containerRect={layer.rect}
        onMouseDown={onStart}
        onMouseUp={onEnd}
        onChange={updatePerspective}
      />
    );
  }

  const rect = cachedRect || layer.rect;
  return (
    <RectControl
      zoom={zoom}
      rect={rect}
      constrainDrag={snap}
      onMouseDown={() => {
        history.beginGesture();
        setCachedRect({ ...layer.rect });
        setCachedPerspective(null);
        if (layer.mask_position) {
          setCachedMask({ ...layer.mask_position });
        }
      }}
      onMouseUp={() => {
        const nextRect = useCachedLayerStore.getState().cachedRect;
        if (nextRect) {
          // Commit from the original layer geometry even while perspective is off.
          layer.perspective_transform = resizeModelPerspective(
            layer.perspective_transform,
            layer.rect,
            nextRect,
          );
          Object.assign(layer.rect, nextRect);
        }
        setCachedRect(null);
        setCachedPerspective(null);
        useCachedLayerStore.getState().setGuides([]);

        const nextMask = useCachedLayerStore.getState().cachedMask;
        if (nextMask) layer.mask_position = normalizeMask(nextMask, layer.rect);
        setCachedMask(null);
        history.endGesture();
      }}
      onResizing={(newRect) => {
        setCachedPerspective(
          resizeModelPerspective(layer.perspective_transform, layer.rect, newRect) ?? null,
        );
        // 已有遮罩随打印区缩放，即使当前暂时关闭遮罩。
        if (layer.mask_position?.width) {
          const widthFactor = newRect.width / layer.rect.width;
          const heightFactor = newRect.height / layer.rect.height;

          updateMask({
            width: layer.mask_position.width * widthFactor,
            height: layer.mask_position.height * heightFactor,
            left: layer.mask_position.left * widthFactor,
            top: layer.mask_position.top * heightFactor,
          });
        }
      }}
      onChange={updateRect}
    />
  );
}
