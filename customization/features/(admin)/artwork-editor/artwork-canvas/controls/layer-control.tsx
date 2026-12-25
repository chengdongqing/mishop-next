import { RectControl, TextRectControl } from "@pod/components/Controls";
import {
  useEditor,
  useEditorActions,
  useEditorApi,
  selectCurrentLayer,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { LayerType } from "@pod/enums/layer";
import { useReposition } from "@pod/hooks/artwork";
import { IArtworkLayer } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { useThrottleFn } from "ahooks";
import classNames from "classnames";
import React, { useRef } from "react";
import { useArtworkFontReady } from "@pod/hooks/artwork/useArtworkFontReady";
import {
  createTextResizeSession,
  applyTextResizePatch,
} from "@pod/utils/artwork/text-resize-layout";
import styles from "../styles.module.css";
import { calculateTranslate } from "../utils";
import GroupControl from "./group-control";
import { useClearSmartGuides, useArtworkSmartGuides } from "../smart-guides";

// 需要排除的图层类型
export const excludedLayerTypes: LayerType[] = [
  LayerType.GROUP,
  LayerType.OPTION,
  LayerType.PRODUCT,
  LayerType.MUSIC,
];

/**
 * 当前图层的控件
 */
export default function LayerControl() {
  const zoom = useEditor((state) => state.zoom);
  const temporaryLayerGroup = useEditor((state) => state.temporaryLayerGroup);
  const currentLayer = useEditor(selectCurrentLayer);

  if (currentLayer?.type === "group" || temporaryLayerGroup.length) {
    return <GroupControl zoom={zoom} />;
  }
  if (!currentLayer || excludedLayerTypes.includes(currentLayer.type)) {
    return null;
  }

  switch (currentLayer.type) {
    case "text":
    case "paragraph":
    case "neon":
      return <TextSizingControl key={currentLayer.id} layer={currentLayer} zoom={zoom} />;
    default:
      return <RectControlWrapper layer={currentLayer} zoom={zoom} />;
  }
}

/**
 * 占位框
 */
export function LayerPlaceholder({
  layer,
  isActive,
  width,
  height,
  zoom,
  cachedRect = null,
  onClick,
}: {
  layer: IArtworkLayer;
  isActive: boolean;
  width: number;
  height: number;
  zoom: number;
  cachedRect?: BoundingRect | null;
  onClick(e: React.MouseEvent<SVGRectElement>): void;
}) {
  const { tools } = layer;
  const { translateX, translateY } = calculateTranslate(layer, cachedRect, zoom);
  const pivotX =
    layer.type === "text" && tools.textAlign === "left"
      ? 0
      : layer.type === "text" && tools.textAlign === "right"
        ? width
        : width / 2;

  return (
    <rect
      className={classNames(styles.layerItem, isActive && styles.active)}
      width={width}
      height={height}
      fill="transparent"
      vectorEffect="non-scaling-stroke"
      pointerEvents="all"
      transform={`translate(${translateX} ${translateY}) rotate(${cachedRect?.angle ?? tools.angle} ${pivotX} ${height / 2})`}
      onClick={(e) => {
        e.stopPropagation();
        onClick(e);
      }}
    />
  );
}

/** A pointer gesture uses one immutable font/geometry baseline. */
function TextSizingControl({ layer, zoom }: { layer: IArtworkLayer; zoom: number }) {
  "use no memo";
  const cachedRect = useEditor((state) => state.rect);
  const { setRect, updateRect, setTextResize, editLayer } = useEditorActions();
  const api = useEditorApi();
  const clearSmartGuides = useClearSmartGuides();
  const snap = useArtworkSmartGuides();
  const session = useRef<ReturnType<typeof createTextResizeSession> | null>(null);
  const finalRect = useRef<BoundingRect | null>(null);
  const fontReady = useArtworkFontReady(layer.tools.fontFamily, layer.tools.fontUrl);
  const { tools } = layer;
  const calculate = (rect: BoundingRect) => {
    // Only allocate/measure on the first actual resize (not rotation or drag).
    session.current ??= createTextResizeSession(layer);
    return session.current.layout(rect);
  };
  const { run: resize, cancel: cancelResize } = useThrottleFn(
    (rect: BoundingRect) => {
      if (api.getState().rect) setTextResize(calculate(rect));
    },
    { wait: 16 },
  );
  const callbacks = {
    resizeable: fontReady,
    constrainDrag: (rect: BoundingRect) => snap(rect, [layer.id], layer),
    onMouseDown: () => {
      cancelResize();
      session.current = null;
      finalRect.current = null;
      setTextResize(null);
      setRect({
        width: tools.width,
        height: tools.height,
        left: tools.left,
        top: tools.top,
        angle: tools.angle,
        originX: tools.originX,
        originY: tools.originY,
      });
    },
    onMouseUp: () => {
      cancelResize();
      clearSmartGuides();
      const rect = finalRect.current ?? api.getState().rect;
      if (rect && api.getState().currentLayerId === layer.id) {
        // Always compute the final layout at the exact final box, even when a
        // throttled intermediate frame has not been delivered.
        const patch = session.current?.layout(rect);
        editLayer(layer.id, (draft) => {
          if (patch) applyTextResizePatch(draft, patch);
          else Object.assign(draft.tools, rect);
        });
      }
      session.current = null;
      finalRect.current = null;
      setTextResize(null);
      setRect(null);
    },
    onResizing: (rect: BoundingRect) => {
      // Record first frame synchronously so a very short gesture still has a
      // sizing baseline at release. Subsequent expensive wrapping is bounded.
      session.current ??= createTextResizeSession(layer);
      finalRect.current = rect;
      resize(rect);
    },
    onChange: (rect: BoundingRect) => {
      // During resize the throttled patch owns BOTH geometry and font, so the
      // control and painted glyph cannot observe different pointer frames.
      if (!session.current) updateRect(rect);
    },
  };
  return layer.type === "text" ? (
    <TextRectControl
      zoom={zoom}
      rect={cachedRect || tools}
      textAlign={tools.textAlign}
      {...callbacks}
    />
  ) : (
    <RectControl
      zoom={zoom}
      rect={cachedRect || tools}
      preserveAspectRatio={false}
      {...callbacks}
    />
  );
}

function RectControlWrapper({ layer, zoom }: { zoom: number; layer: IArtworkLayer }) {
  const cachedRect = useEditor((state) => state.rect);
  const { setRect, updateRect, editLayer } = useEditorActions();
  const api = useEditorApi();
  const clearSmartGuides = useClearSmartGuides();
  const { reposition, saveReposition, handleOriginImageTransform } = useReposition();
  const { tools } = layer;
  const snap = useArtworkSmartGuides();

  return (
    <RectControl
      zoom={zoom}
      rect={cachedRect || tools}
      constrainDrag={(rect) => snap(rect, [layer.id], layer)}
      preserveAspectRatio={!["paragraph", "color", "neon"].includes(layer.type)}
      borderColor={reposition ? "#ffc107" : undefined}
      label={reposition ? "Repositioning..." : undefined}
      onMouseDown={() => {
        if (!reposition) {
          setRect({
            width: tools.width,
            height: tools.height,
            left: tools.left,
            top: tools.top,
            angle: tools.angle,
            originX: tools.originX,
            originY: tools.originY,
          });
        }
      }}
      onMouseUp={() => {
        clearSmartGuides();
        if (reposition) {
          saveReposition();
        } else {
          // 原图缩放、旋转后有重新定位的剪贴画可能要调整位置
          if (layer?.type === "image") {
            handleOriginImageTransform();
          }

          editLayer(layer.id, (draft) => Object.assign(draft.tools, api.getState().rect));
          setRect(null);
        }
      }}
      onChange={updateRect}
    />
  );
}
