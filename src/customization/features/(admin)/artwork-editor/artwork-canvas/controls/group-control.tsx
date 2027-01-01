import { adjustClipartReposition } from "@pod/utils/artwork/clipart-placement";
import { useShallow } from "zustand/react/shallow";
import { RectControl } from "@pod/components/Controls";
import {
  selectArtworkSize,
  useEditor,
  useEditorActions,
  useEditorApi,
  selectLayers,
  selectCurrentLayer,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { AlignTypes } from "@pod/enums/layer";
import { IArtworkLayer } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { calculateCosSinValues } from "@pod/utils/geometry";
import {
  createTextResizeSession,
  applyTextResizePatch,
  isTextSizedLayer,
} from "@pod/utils/artwork/text-resize-layout";
import { useEffect, useMemo, useRef } from "react";
import { nonResizableLayerTypes } from "../utils";
import { useClearSmartGuides, useArtworkSmartGuides } from "../smart-guides";

export default function GroupControl({ zoom }: { zoom: number }) {
  const layers = useEditor(selectLayers);
  const currentLayer = useEditor(selectCurrentLayer);
  const temporaryLayerGroup = useEditor((state) => state.temporaryLayerGroup);
  const cachedRect = useEditor((state) => state.rect);
  const { setRect, updateRect } = useEditorActions();
  const clearSmartGuides = useClearSmartGuides();
  const active = useRef(false);
  const snap = useArtworkSmartGuides();

  /**
   * 合并选中的图层（包括group和独立图层）
   */
  const children = useMemo(() => {
    const groupLayers = layers.filter((layer) => {
      return (
        layer.pid === currentLayer?.layer_id &&
        layer.visible &&
        layer.selectable &&
        !nonResizableLayerTypes.includes(layer.type)
      );
    });

    const independentLayers = layers.filter((layer) => {
      return (
        temporaryLayerGroup.includes(layer.id) &&
        layer.visible &&
        layer.selectable &&
        !nonResizableLayerTypes.includes(layer.type)
      );
    });

    return groupLayers.concat(independentLayers);
  }, [currentLayer, layers, temporaryLayerGroup]);

  /**
   * 初始化组控件的边界位置
   */
  useSetupBoundingBox(children, setRect, active);

  // 处理拖动
  const handleDrag = useDrag(children, updateRect);
  // 处理旋转
  const handleRotate = useRotate(children, updateRect);
  // 处理缩放
  const textSessions = useRef(new Map<number, ReturnType<typeof createTextResizeSession>>());
  const handleResize = useResize(children, updateRect, textSessions.current);

  /**
   * 处理一键对齐
   */
  useGroupAlign(cachedRect, handleDrag);

  return (
    cachedRect && (
      <RectControl
        zoom={zoom}
        rect={cachedRect}
        label={children.length}
        constrainDrag={(rect) =>
          snap(
            rect,
            children.map((layer) => layer.id),
          )
        }
        onMouseDown={() => {
          active.current = true;
          textSessions.current.clear();
        }}
        onMouseUp={() => {
          active.current = false;
          textSessions.current.clear();
          clearSmartGuides();
        }}
        onDragging={handleDrag}
        onRotating={handleRotate}
        onResizing={handleResize}
      />
    )
  );
}

function useSetupBoundingBox(
  children: IArtworkLayer[],
  setRect: (rect: BoundingRect | null) => void,
  active: React.RefObject<boolean>,
) {
  useEffect(() => {
    if (active.current) return;
    if (!children.length) {
      setRect(null);
      return;
    }

    let minX = Infinity;
    let maxX = -Infinity;
    let minY = Infinity;
    let maxY = -Infinity;

    children.forEach((layer) => {
      const { tools } = layer;
      const layerRect = { ...tools };

      if (layer.type === "text") {
        const { cosTheta, sinTheta } = calculateCosSinValues(tools.angle);

        // 根据 textAlign 计算视觉中心
        let visualCenterX = tools.left;
        let visualCenterY = tools.top;
        const centerWidth = tools.width / 2;
        const centerHeight = tools.height / 2;

        if (tools.textAlign === "left") {
          visualCenterX = tools.left + centerWidth * cosTheta;
          visualCenterY = tools.top + centerWidth * sinTheta;
        } else if (tools.textAlign === "right") {
          visualCenterX = tools.left - centerWidth * cosTheta;
          visualCenterY = tools.top - centerWidth * sinTheta;
        }

        // 以视觉中心构造未旋转的矩形
        layerRect.left = visualCenterX - centerWidth;
        layerRect.top = visualCenterY - centerHeight;
        layerRect.width = tools.width;
        layerRect.height = tools.height;
      }

      const rotatedRect = getRotatedBoundingBox(layerRect);

      minX = Math.min(minX, rotatedRect.left);
      maxX = Math.max(maxX, rotatedRect.left + rotatedRect.width);
      minY = Math.min(minY, rotatedRect.top);
      maxY = Math.max(maxY, rotatedRect.top + rotatedRect.height);
    });

    setRect({
      angle: 0,
      left: minX,
      top: minY,
      width: maxX - minX,
      height: maxY - minY,
    });
  }, [children, setRect, active]);
  useEffect(() => () => setRect(null), [setRect]);
}

function getRotatedBoundingBox(rect: {
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
}) {
  const { left, top, width, height, angle } = rect;
  const centerX = left + width / 2;
  const centerY = top + height / 2;

  const { cosTheta, sinTheta } = calculateCosSinValues(angle);

  const corners = [
    { x: left, y: top },
    { x: left + width, y: top },
    { x: left + width, y: top + height },
    { x: left, y: top + height },
  ].map(({ x, y }) => ({
    x: centerX + (x - centerX) * cosTheta - (y - centerY) * sinTheta,
    y: centerY + (x - centerX) * sinTheta + (y - centerY) * cosTheta,
  }));

  const minX = Math.min(...corners.map((c) => c.x));
  const maxX = Math.max(...corners.map((c) => c.x));
  const minY = Math.min(...corners.map((c) => c.y));
  const maxY = Math.max(...corners.map((c) => c.y));

  return {
    left: minX,
    top: minY,
    width: maxX - minX,
    height: maxY - minY,
  };
}

function useDrag(children: IArtworkLayer[], updateRect: (rect: Partial<BoundingRect>) => void) {
  const { editLayers } = useEditorActions();
  const api = useEditorApi();
  return function handleDrag(rect: BoundingRect) {
    const previous = api.getState().rect;
    if (!previous) return;
    const dx = rect.left - previous.left;
    const dy = rect.top - previous.top;

    const childIds = new Set(children.map((item) => item.id));
    editLayers((draft) => {
      draft
        .filter((item) => childIds.has(item.id))
        .forEach((layer) => {
          layer.tools.left += dx;
          layer.tools.top += dy;
        });
    });

    updateRect(rect);
  };
}

function useRotate(children: IArtworkLayer[], updateRect: (rect: Partial<BoundingRect>) => void) {
  const { editLayers } = useEditorActions();
  const api = useEditorApi();
  return function handleRotate(angle: number) {
    const previous = api.getState().rect;
    if (!previous) return;

    const angleDiff = angle - previous.angle;
    const { cosTheta, sinTheta } = calculateCosSinValues(angleDiff);

    // 计算组的中心点
    const groupCenterX = previous.left + previous.width / 2;
    const groupCenterY = previous.top + previous.height / 2;

    const childIds = new Set(children.map((item) => item.id));
    editLayers((draft) => {
      draft
        .filter((item) => childIds.has(item.id))
        .forEach((layer) => {
          const tools = layer.tools;

          // 计算子图层相对于中心点的偏移
          const layerCenterX = layer.type === "text" ? tools.left : tools.left + tools.width / 2;
          const layerCenterY = layer.type === "text" ? tools.top : tools.top + tools.height / 2;
          const offsetX = layerCenterX - groupCenterX;
          const offsetY = layerCenterY - groupCenterY;

          // 应用旋转变换
          const rotatedOffsetX = offsetX * cosTheta - offsetY * sinTheta;
          const rotatedOffsetY = offsetX * sinTheta + offsetY * cosTheta;

          // 更新子图层的位置和角度
          if (layer.type === "text") {
            tools.left = groupCenterX + rotatedOffsetX;
          } else {
            tools.left = groupCenterX + rotatedOffsetX - tools.width / 2;
          }
          if (layer.type === "text") {
            tools.top = groupCenterY + rotatedOffsetY;
          } else {
            tools.top = groupCenterY + rotatedOffsetY - tools.height / 2;
          }
          if (layer.type === "image") adjustClipartReposition(tools, null, angleDiff);
          tools.angle = (tools.angle || 0) + angleDiff; // 累加旋转角度
        });
    });

    // 更新控件角度
    updateRect({ angle });
  };
}

function useResize(
  children: IArtworkLayer[],
  updateRect: (rect: Partial<BoundingRect>) => void,
  textSessions: Map<number, ReturnType<typeof createTextResizeSession>>,
) {
  const { editLayers } = useEditorActions();
  const api = useEditorApi();
  return function handleResize(rect: BoundingRect) {
    const cachedRect = api.getState().rect;
    if (!cachedRect) return;
    // 计算缩放系数 Calculate scale factors
    const scaleX = rect.width / cachedRect.width;
    const scaleY = rect.height / cachedRect.height;

    // 基于新尺寸的中心点 New center based on new dimensions
    const newCenterX = rect.left + rect.width / 2;
    const newCenterY = rect.top + rect.height / 2;

    // 缓存矩形的中心点
    const oldCenterX = cachedRect.left + cachedRect.width / 2;
    const oldCenterY = cachedRect.top + cachedRect.height / 2;

    const childIds = new Set(children.map((item) => item.id));
    editLayers((draft) => {
      // 相对新中心点缩放每一个子图层 Scale each child relative to the new center
      draft
        .filter((item) => childIds.has(item.id))
        .forEach((layer) => {
          const { tools } = layer;

          // 计算相对于缓存中心点的偏移
          const oldOffsetX =
            layer.type === "text"
              ? tools.left - oldCenterX
              : tools.left + tools.width / 2 - oldCenterX;
          const oldOffsetY =
            layer.type === "text"
              ? tools.top - oldCenterY
              : tools.top + tools.height / 2 - oldCenterY;

          // 缩放偏移 Scale the offset
          const newOffsetX = oldOffsetX * scaleX;
          const newOffsetY = oldOffsetY * scaleY;

          // 根据新的中心点计算新的位置 Calculate new position from new center
          const newLeft = newCenterX + newOffsetX;
          const newTop = newCenterY + newOffsetY;

          if (layer.type === "image")
            adjustClipartReposition(tools, {
              ...tools,
              width: tools.width * scaleX,
              height: tools.height * scaleY,
            });
          const isText = isTextSizedLayer(layer);
          let textSession = textSessions.get(layer.id);
          if (isText && !textSession) {
            // Snapshot before mutating draft geometry.
            textSession = createTextResizeSession(structuredClone(layer));
            textSessions.set(layer.id, textSession);
          }
          if (layer.type === "text") {
            // 缩放宽高，调整位置  Scale width and height, then adjust position
            tools.width *= scaleX;
            tools.height *= scaleY;
            tools.left = newLeft;
            tools.top = newTop;
          } else {
            // 缩放宽高，调整位置  Scale width and height, then adjust position
            tools.width *= scaleX;
            tools.height *= scaleY;
            tools.left = newLeft - tools.width / 2;
            tools.top = newTop - tools.height / 2;
          }
          if (textSession) {
            applyTextResizePatch(
              layer,
              textSession.layout({
                width: tools.width,
                height: tools.height,
                left: tools.left,
                top: tools.top,
                angle: tools.angle,
                originX: tools.originX,
                originY: tools.originY,
              }),
            );
          }
        });
    });

    updateRect(rect);
  };
}

function useGroupAlign(rect: BoundingRect | null, handleDrag: (rect: BoundingRect) => void) {
  const alignEvent$ = useEditor((state) => state.alignEvent$);
  const artworkSize = useEditor(useShallow(selectArtworkSize));

  alignEvent$.useSubscription((align) => {
    if (!rect || !artworkSize) return;

    const { rotatedWidth, rotatedHeight } = calculateRotatedBoundingRect();
    const { width, height } = artworkSize;

    const newRect: Partial<BoundingRect> = {};

    switch (align) {
      case AlignTypes.TOP:
        newRect.top = rotatedHeight / 2 - rect.height / 2;
        break;
      case AlignTypes.BOTTOM:
        newRect.top = height - (rotatedHeight / 2 + rect.height / 2);
        break;
      case AlignTypes.LEFT:
        newRect.left = rotatedWidth / 2 - rect.width / 2;
        break;
      case AlignTypes.RIGHT:
        newRect.left = width - (rotatedWidth / 2 + rect.width / 2);
        break;
      case AlignTypes.HORIZONTAL:
        newRect.left = width / 2 - rect.width / 2;
        break;
      case AlignTypes.VERTICAL:
        newRect.top = height / 2 - rect.height / 2;
        break;
    }

    handleDrag({ ...rect, ...newRect });
  });

  function calculateRotatedBoundingRect() {
    const { width, height, angle } = rect!;
    const { cosTheta, sinTheta } = calculateCosSinValues(angle);

    return {
      rotatedWidth: Math.abs(width * cosTheta) + Math.abs(height * sinTheta),
      rotatedHeight: Math.abs(width * sinTheta) + Math.abs(height * cosTheta),
    };
  }
}
