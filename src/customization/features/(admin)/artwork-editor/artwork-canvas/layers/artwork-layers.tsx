import { MishopSvgLayer, NeutralSvgLayer } from "@pod/rendering/mishop-adapter/svg-layer";
import { LayerPlaceholder } from "../controls/layer-placeholder";
import { moveMishopLayer } from "@pod/rendering/mishop-adapter/geometry";
import { useEngineAdapter } from "@pod/rendering/engines";
import { defineEngineAdapters } from "@pod/rendering/engine-contract";
import type { ComponentType, ReactNode } from "react";
import type { BoundingRect } from "@pod/types/common";
import type { Lighting, Finish } from "@pod/utils/artwork/material";
import type { OnDragMouseDown } from "@pod/components/Controls/types";
import { SceneOrder } from "@pod/components/ArtworkCanvas/NativeCanvasSurface";
import {
  NativeArtworkLayer,
  NativeRepositionLayer,
} from "@pod/components/ArtworkCanvas/NativeArtworkLayer";
import { findSharedLayer } from "@pod/utils/artwork/imageLayerUtils";
import { CanvasContext, boxFor } from "@pod/components/ArtworkCanvas/interaction";
import { useContext, useLayoutEffect } from "react";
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
import { MishopAssetProvider } from "@pod/rendering/mishop-adapter/scene";
import { useMemo } from "react";
import type { ImageLayer } from "render-lattice/core";
import { createCurvePath } from "@pod/utils/geometry";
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
  const { Stack } = useEngineAdapter(editorLayerAdapters);
  const children = ordered.map((layer) =>
    layer.id === reposition?.layerId ? (
      <ActiveRepositioningLayer key={layer.id} reposition={reposition} />
    ) : (
      <ArtworkLayer
        key={layer.id}
        layer={layer}
        isActive={currentLayerId === layer.id && layer.visible}
      />
    ),
  );
  return <Stack ids={ordered.map((layer) => layer.id)}>{children}</Stack>;
}

function ActiveRepositioningLayer({
  reposition,
}: {
  reposition: NonNullable<import("@pod/types/artwork").IEditorClipartReposition>;
}) {
  const cachedRect = useEditor((state) => state.rect);
  const { Reposition } = useEngineAdapter(editorLayerAdapters);
  return <Reposition reposition={reposition} cachedRect={cachedRect} />;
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
  const { setSelection, editLayer, setRect, updateRect } = useEditorActions();
  const zoom = useEditor((state) => state.zoom);
  const { layerId: detailLayerId } = useParams();
  const navigate = useNavigate();
  const input = useRenderLayer(layer, isActive);
  const { Layer } = useEngineAdapter(editorLayerAdapters);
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
      setRect({
        left: tools.left,
        top: tools.top,
        width: tools.width,
        height: tools.height,
        angle: tools.angle,
        originX: tools.originX,
        originY: tools.originY,
      });
    },
    onDrag(e) {
      const next = snap({ ...tools, ...e.style }, [layer.id], layer);
      // Direct image drags use the same temporary geometry as selected
      // controls. Updating the artwork here rebuilt the live buyer preview
      // and form groups every pointer frame.
      updateRect({ left: next.left, top: next.top });
    },
    onDragEnd() {
      const state = api.getState();
      const rect = state.currentLayerId === layer.id ? state.rect : null;
      if (rect) {
        editLayer(layer.id, (draft) => {
          const moved = moveMishopLayer(draft, rect.left, rect.top);
          if (moved) Object.assign(draft.tools, moved);
        });
        setRect(null);
      }
      clearSmartGuides();
    },
  });

  return <Layer {...input} hitLayer={layer} onDragStart={handleDragStart} />;
});

/**
 * 渲染图层
 */
function useRenderLayer(layer: IArtworkLayer, isActive: boolean) {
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
  const handleClick = useMemoizedFn(
    (layer: IArtworkLayer, e: Pick<MouseEvent, "metaKey" | "ctrlKey">) => {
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
    },
  );

  const light = useEditor((state) => state.artwork?.plan_config?.materialLight);
  const hoverFinish = useEditor((state) => (isActive ? state.hoverFinish : null));
  const linkedCalendar = useEditor((state) => {
    if (layer.type !== "calendar") return undefined;
    const source = findSharedLayer(selectLayers(state), layer.property) ?? layer;
    const id = source.property.anotherLayer?.layer;
    return id
      ? selectLayers(state).find(
          (item) => (item.id === id || item.layer_id === id) && item.type === "calendar",
        )
      : undefined;
  });
  const calendarShared = useEditor((state) =>
    layer.type === "calendar" ? findSharedLayer(selectLayers(state), layer.property) : undefined,
  );
  return {
    layer: isActive && textResize ? previewTextResize(layer, textResize) : layer,
    isActive,
    cacheRect: isActive ? cachedRect : null,
    light,
    hoverFinish,
    sharedLayer: layer.type === "calendar" ? calendarShared : sharedLayer,
    linkedCalendar,
    handleClick,
  };
}

interface EditorLayerProps {
  layer: IArtworkLayer;
  hitLayer: IArtworkLayer;
  isActive: boolean;
  cacheRect: BoundingRect | null;
  light?: Lighting;
  hoverFinish?: Finish | "none" | null;
  sharedLayer?: IArtworkLayer;
  linkedCalendar?: IArtworkLayer;
  handleClick: (layer: IArtworkLayer, event: Pick<MouseEvent, "metaKey" | "ctrlKey">) => void;
  onDragStart: OnDragMouseDown;
}
function CanvasEditorLayer({
  layer,
  hitLayer,
  isActive,
  cacheRect,
  light,
  hoverFinish,
  sharedLayer,
  linkedCalendar,
  handleClick,
  onDragStart,
}: EditorLayerProps) {
  const tools = hitLayer.tools;
  const surface = useContext(CanvasContext);
  useLayoutEffect(() => {
    if (
      !surface ||
      !hitLayer.visible ||
      !hitLayer.selectable ||
      (hitLayer.type === "image" && !hitLayer.url) ||
      !["text", "paragraph", "image", "calendar", "color", "neon"].includes(hitLayer.type)
    )
      return;
    surface.layers.set(hitLayer.id, {
      box: boxFor(tools, hitLayer.type === "text" ? (tools.textAlign ?? "center") : undefined),
      cursor: "pointer",
      start: onDragStart,
      click: (e) => handleClick(hitLayer, e),
    });
    return () => {
      surface.layers.delete(hitLayer.id);
    };
  }, [surface, hitLayer, tools, onDragStart, handleClick]);
  return (
    <NativeArtworkLayer
      layer={layer}
      editor
      cachedRect={cacheRect}
      light={light}
      hoverFinish={hoverFinish}
      isActive={isActive}
      sharedLayer={sharedLayer}
      linkedCalendar={linkedCalendar}
    />
  );
}
function SvgEditorLayer(props: EditorLayerProps) {
  const { hitLayer: layer, onDragStart } = props;
  const { tools } = layer;
  return (
    <g
      data-font-url={tools.fontUrl || undefined}
      data-font-family={tools.fontUrl ? tools.fontFamily : undefined}
      data-layer={layer.id + "-" + layer.title}
      display={layer.visible ? undefined : "none"}
      pointerEvents="none"
      onMouseDown={(e) => {
        if (e.button !== LEFT_MOUSE_BUTTON) return;
        e.preventDefault();

        if (!layer.selectable) return;

        onDragStart(e.nativeEvent);
      }}
    >
      {renderSvgContent(props)}
    </g>
  );
}
function renderSvgContent({
  layer,
  isActive,
  cacheRect,
  light,
  hoverFinish,
  sharedLayer,
  linkedCalendar,
  handleClick,
}: EditorLayerProps) {
  if (!["text", "paragraph", "image", "color", "calendar", "neon"].includes(layer.type))
    return null;
  if (layer.type === "image" && !layer.url) return null;
  const tools = layer.tools;
  const width = cacheRect?.width ?? tools.width,
    height = cacheRect?.height ?? tools.height;
  const angle = cacheRect?.angle ?? tools.angle;
  const left = cacheRect?.left ?? tools.left,
    top = cacheRect?.top ?? tools.top;
  const fixed = layer.property.base_text?.scaleOn ? layer.property.base_text.fixedWidth : undefined;
  return (
    <>
      <MishopSvgLayer
        layer={layer}
        options={{
          editor: true,
          cachedRect: cacheRect,
          light,
          hoverFinish,
          sharedLayer,
          linkedCalendar,
          isActive,
        }}
      />
      {layer.type === "text" && (
        <g transform={`translate(${left} ${top}) rotate(${angle})`} pointerEvents="none">
          {isActive && tools.curveEnable && tools.curveRadius && (
            <path
              d={
                createCurvePath(tools.curveRadius, tools.fontSize!, tools.textAlign === "center") ??
                undefined
              }
              fill="none"
              stroke="#00c4cc"
            />
          )}
          {fixed && (
            <rect
              x={tools.textAlign === "left" ? 0 : tools.textAlign === "right" ? -fixed : -fixed / 2}
              y={-height / 2}
              width={fixed}
              height={height}
              fill="none"
              stroke="#32aafb"
            />
          )}
        </g>
      )}
      <LayerPlaceholder
        layer={layer}
        isActive={isActive}
        width={width}
        height={height}
        zoom={1}
        cachedRect={cacheRect}
        onClick={(e) => handleClick(layer, e)}
      />
    </>
  );
}

export function SvgRepositioningLayer({ reposition, cachedRect }: RepositionProps) {
  const projected = useMemo(() => {
    if (!cachedRect || !reposition.clipartUrl) return undefined;
    const assets = new MishopAssetProvider();
    const { width, height } = cachedRect;
    const layer: ImageLayer = {
      id: String(reposition.layerId),
      type: "image",
      assetId: assets.register(reposition.clipartUrl),
      x: cachedRect.left - (cachedRect.originX === "center" ? width / 2 : 0),
      y: cachedRect.top - (cachedRect.originY === "center" ? height / 2 : 0),
      width,
      height,
      rotation: cachedRect.angle,
      fit: "stretch",
    };
    return { assets, layer };
  }, [reposition, cachedRect]);
  return projected ? <NeutralSvgLayer {...projected} /> : null;
}
type StackProps = { ids: readonly number[]; children: ReactNode };
type RepositionProps = {
  reposition: NonNullable<import("@pod/types/artwork").IEditorClipartReposition>;
  cachedRect: BoundingRect | null;
};
interface EditorLayerAdapter {
  Stack: ComponentType<StackProps>;
  Layer: ComponentType<EditorLayerProps>;
  Reposition: ComponentType<RepositionProps>;
}
const editorLayerAdapters = defineEngineAdapters<EditorLayerAdapter>({
  svg: {
    Stack: ({ children }) => <g data-artwork-layers="">{children}</g>,
    Layer: SvgEditorLayer,
    Reposition: ({ reposition, cachedRect }) => (
      <g>
        <SvgRepositioningLayer reposition={reposition} cachedRect={cachedRect} />
      </g>
    ),
  },
  canvas: {
    Stack: ({ ids, children }) => (
      <>
        <SceneOrder ids={ids} />
        {children}
      </>
    ),
    Layer: CanvasEditorLayer,
    Reposition: NativeRepositionLayer,
  },
});
