import useDrag from "@pod/components/Controls/hooks/useDrag";
import { LEFT_MOUSE_BUTTON } from "@pod/components/Controls/utils";
import {
  useEditor,
  useEditorApi,
  useEditorActions,
  selectLayers,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { ImageLayerOption, LayerType } from "@pod/enums/layer";
import useLayerManager from "@pod/hooks/artwork/useLayerManager";
import { previewTextResize } from "@pod/utils/artwork/text-resize-layout";
import { IArtworkLayer } from "@pod/types/artwork";
import { useMemoizedFn } from "ahooks";
import React, { memo } from "react";
import { useNavigate, useParams } from "@pod/routing/navigation";
import CalendarLayer from "./calendar-layer";
import ColorLayer from "./color-layer";
import ImageLayer, { RepositioningLayer } from "./image-layer";
import NeonLayer from "./neon-layer";
import TextLayer from "./text-layer";
import { useClearSmartGuides, useArtworkSmartGuides } from "../smart-guides";

export default function ArtworkLayers() {
  const currentLayerId = useEditor((state) => state.currentLayerId);
  const layers = useEditor(selectLayers);
  const reposition = useEditor((state) => state.reposition);

  // SVG uses paint order rather than HTML z-index. Keep all keyed layers
  // under the same parent so selection does not remount a dragging layer.
  const ordered = [...layers].sort((a, b) => {
    const order = (layer: IArtworkLayer) =>
      layer.id === reposition?.layerId
        ? reposition.zIndex
        : currentLayerId === layer.id && layer.visible
          ? 996
          : layer.index_layer;
    return order(a) - order(b);
  });
  return (
    <g data-artwork-layers="">
      {ordered.map((layer) =>
        layer.id === reposition?.layerId ? (
          <g key={layer.id}>
            <ActiveRepositioningLayer reposition={reposition} />
          </g>
        ) : (
          <ArtworkLayer
            key={layer.id}
            layer={layer}
            isActive={currentLayerId === layer.id && layer.visible}
          />
        ),
      )}
    </g>
  );
}

function ActiveRepositioningLayer({
  reposition,
}: {
  reposition: NonNullable<import("@pod/types/artwork").IEditorClipartReposition>;
}) {
  const cachedRect = useEditor((state) => state.rect);
  return <RepositioningLayer reposition={reposition} cachedRect={cachedRect} zoom={1} />;
}

const ArtworkLayer = memo(function ArtworkLayer({
  layer,
  isActive,
}: {
  layer: IArtworkLayer;
  isActive: boolean;
}) {
  const { tools } = layer;
  const api = useEditorApi();
  const { setSelection, editLayer } = useEditorActions();
  const zoom = useEditor((state) => state.zoom);
  const { layerId: detailLayerId } = useParams();
  const navigate = useNavigate();
  const renderLayer = useRenderLayer(layer, isActive);
  const clearSmartGuides = useClearSmartGuides();
  const snap = useArtworkSmartGuides();

  /**
   * 支持未选中状态下直接拖拽
   */
  const [handleDragStart] = useDrag({
    styles: {
      left: tools.left,
      top: tools.top,
    },
    scale: zoom,
    onDragStart() {
      // 自动选中此图层
      if (layer.id !== api.getState().currentLayerId) {
        setSelection({ currentLayerId: layer.id, temporaryLayerGroup: [] });
        // Keep the URL-driven property panel synchronized when another layer
        // becomes selected by dragging directly from the canvas.
        if (detailLayerId && Number(detailLayerId) !== layer.id)
          navigate(layer.id.toString(), { replace: true });
      }
    },
    onDrag(e) {
      const next = snap({ ...tools, ...e.style }, [layer.id], layer);
      editLayer(layer.id, (draft) => Object.assign(draft.tools, next));
    },
    onDragEnd: clearSmartGuides,
  });

  return (
    <g
      data-layer={layer.id + "-" + layer.title}
      display={layer.visible ? undefined : "none"}
      pointerEvents="none"
      onMouseDown={(e) => {
        if (e.button !== LEFT_MOUSE_BUTTON) return;
        e.preventDefault();

        if (!layer.selectable) return;

        handleDragStart(e.nativeEvent);
      }}
    >
      {renderLayer(layer, isActive)}
    </g>
  );
});

/**
 * 渲染图层
 */
function useRenderLayer(layer: IArtworkLayer, isActive: boolean) {
  const zoom = 1;
  const sharedLayer = useEditor((state) => {
    const { property } = layer;
    return ((layer.type === LayerType.IMAGE &&
      property.individuation_image?.option === ImageLayerOption.SHARE_LAYER) ||
      (layer.type === LayerType.CALENDAR && property.calendar?.option === 2)) &&
      property.anotherLayer?.layer
      ? selectLayers(state).find((item) => item.layer_id === property.anotherLayer?.layer)
      : undefined;
  });
  const { layerId } = useParams();
  const navigate = useNavigate();
  const cachedRect = useEditor((state) => (isActive ? state.rect : null));
  const textResize = useEditor((state) =>
    isActive && state.textResize?.layerId === layer.id ? state.textResize : null,
  );

  const layerManager = useLayerManager();

  /**
   * 处理图层点击事件
   */
  const handleClick = useMemoizedFn((layer: IArtworkLayer, e: React.MouseEvent<SVGRectElement>) => {
    if (!layer.selectable) {
      return;
    }

    if (layerId) {
      navigate(layer.id.toString(), {
        replace: true,
      });
    } else {
      layerManager.select(layer, e.metaKey || e.ctrlKey);
    }
  });

  return function renderLayer(layer: IArtworkLayer, isActive: boolean) {
    const cacheRect = isActive ? cachedRect : null;
    if (isActive && textResize) layer = previewTextResize(layer, textResize);
    const { tools, property } = layer;

    const property1 = sharedLayer?.property;
    const currentProperty = property1 || property;

    switch (layer.type) {
      case "image":
        const imageUrl = layer.url;
        const map = currentProperty.map;

        return (
          <ImageLayer
            layer={layer}
            zoom={zoom}
            cachedRect={cacheRect}
            isActive={isActive}
            onClick={handleClick}
            left={tools.left}
            top={tools.top}
            width={tools.width}
            height={tools.height}
            angle={tools.angle}
            flipX={tools.flipX}
            flipY={tools.flipY}
            url={imageUrl}
            snapshot={
              property.individuation_image?.option === ImageLayerOption.MAP
                ? property.map?.snapshot
                : undefined
            }
            imageUploadType={currentProperty.imageUpload?.type}
            customShapeEnabled={currentProperty.imageUpload?.customShape?.enabled}
            customShapeUrl={
              currentProperty.imageUpload?.customShape?.type === 1
                ? currentProperty.imageUpload?.customShape?.libraryShapeUrl
                : currentProperty.imageUpload?.customShape?.uploadShapeUrl
            }
            option={property.individuation_image?.option}
            shadowEnabled={tools.shadowEnabled}
            shadowX={tools.shadowX}
            shadowY={tools.shadowY}
            shadowBlur={tools.shadowBlur}
            shadowColor={tools.shadowColor}
            sharedLayer={sharedLayer}
            mapShowMarker={map?.showMarker}
            mapMarkerIcon={map?.markerIcon}
            mapMarkerWidth={map?.markerWidth}
            mapMarkerHeight={map?.markerHeight}
          />
        );
      case "paragraph":
      case "text":
        return (
          <TextLayer
            layer={layer}
            zoom={zoom}
            cachedRect={cacheRect}
            isActive={isActive}
            onClick={handleClick}
          />
        );
      case "color":
        return (
          <ColorLayer
            layer={layer}
            zoom={zoom}
            cachedRect={cacheRect}
            isActive={isActive}
            onClick={handleClick}
            left={tools.left}
            top={tools.top}
            angle={tools.angle}
            width={tools.width}
            height={tools.height}
            fill={tools.fill}
          />
        );
      case "calendar":
        return (
          <CalendarLayer
            layer={layer}
            zoom={zoom}
            cachedRect={cacheRect}
            isActive={isActive}
            onClick={handleClick}
          />
        );
      case "neon":
        return (
          <NeonLayer
            layer={layer}
            zoom={zoom}
            cachedRect={cacheRect}
            isActive={isActive}
            onClick={handleClick}
          />
        );
    }
  };
}
