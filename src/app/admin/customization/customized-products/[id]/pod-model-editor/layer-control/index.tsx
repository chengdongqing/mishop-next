"use no memo";
import { MaskControl, PerspectiveControl, RectControl } from "@pod/components/Controls";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";
import { ICampaignLayer } from "@pod/types/campaign";
import { useEffect } from "react";
import { useShallow } from "zustand/react/shallow";
import { useModelSmartGuides } from "../model-smart-guides";
import { normalizeMask } from "@pod/components/Controls/MaskControl/mask-geometry";
import { createPerspectiveMatrix3D } from "@pod/utils/geometry";

export default function LayerControl({ layer, zoom }: { layer: ICampaignLayer; zoom: number }) {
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

  if (layer?.mask_editing) {
    return (
      <MaskControl
        zoom={zoom}
        perspective={layer.perspective_enabled ? layer.perspective_transform : undefined}
        matrix3d={
          layer.perspective_enabled && layer.perspective_transform
            ? createPerspectiveMatrix3D(
                layer.rect.width * zoom,
                layer.rect.height * zoom,
                layer.perspective_transform,
                zoom,
              )
            : undefined
        }
        position={normalizeMask(cachedMask || layer.mask_position, layer.rect)}
        containerRect={layer.rect}
        onMouseDown={() => {
          history.beginGesture();
          setCachedMask(normalizeMask(layer.mask_position, layer.rect));
        }}
        onMouseUp={() => {
          layer.mask_position = normalizeMask(
            useCachedLayerStore.getState().cachedMask ?? layer.mask_position,
            layer.rect,
          );
          setCachedMask(null);
          history.endGesture();
        }}
        onChange={updateMask}
      />
    );
  } else if (layer.perspective_editing) {
    return (
      <PerspectiveControl
        zoom={zoom}
        transform={cachedPerspective || layer.perspective_transform!}
        containerRect={layer.rect}
        onMouseDown={() => {
          history.beginGesture();
          if (layer.perspective_transform) {
            setCachedPerspective({
              ...layer.perspective_transform,
            });
          }
        }}
        onMouseUp={() => {
          Object.assign(
            layer.perspective_transform!,
            useCachedLayerStore.getState().cachedPerspective,
          );
          setCachedPerspective(null);
          history.endGesture();
        }}
        onChange={updatePerspective}
      />
    );
  }

  return (
    <RectControl
      zoom={zoom}
      rect={cachedRect || layer.rect}
      resizeable={!layer.perspective_enabled}
      constrainDrag={snap}
      onMouseDown={() => {
        history.beginGesture();
        setCachedRect({ ...layer.rect });
        if (layer.mask_position) {
          setCachedMask({ ...layer.mask_position });
        }
      }}
      onMouseUp={() => {
        Object.assign(layer.rect, useCachedLayerStore.getState().cachedRect);
        setCachedRect(null);
        useCachedLayerStore.getState().setGuides([]);

        const nextMask = useCachedLayerStore.getState().cachedMask;
        if (nextMask) layer.mask_position = normalizeMask(nextMask, layer.rect);
        setCachedMask(null);
        history.endGesture();
      }}
      onResizing={(newRect) => {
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
