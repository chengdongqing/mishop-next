import { BoundingRect, Position } from "@pod/types/common";
import { setMouseEventListener } from "@pod/utils/document";
import type { IPerspectiveTransform } from "@pod/types/campaign";
import { normalizeMask, updateMaskGeometry } from "./mask-geometry";
import { createLayerPointerMapper } from "../layer-pointer-geometry";
import React from "react";
import styles from "./MaskControl.module.css";
import {
  projectionDirections,
  rectCorners,
  controlTokens,
  projectionCursor,
} from "render-lattice/editor";

interface MaskControlProps {
  // 缩放系数
  zoom: number;
  // 3d矩阵参数
  matrix3d?: string | null;
  perspective?: IPerspectiveTransform;
  // 遮罩位置和大小
  position: Position;
  // 容器位置和大小
  containerRect: BoundingRect;

  // 鼠标按下回调
  onMouseDown?(): void;

  // 鼠标松开回调
  onMouseUp?(): void;

  // 数据更新回调
  onChange(position: Position): void;
}

/**
 * 遮罩编辑控件
 */
export function MaskControl({
  zoom,
  matrix3d,
  perspective,
  position,
  containerRect,
  onMouseDown,
  onMouseUp,
  onChange,
}: MaskControlProps) {
  const mask = normalizeMask(position, containerRect);
  const corners = rectCorners({ left: 0, top: 0, width: mask.width, height: mask.height });

  function handleGesture(e: React.MouseEvent<HTMLElement>, direction?: string) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const wrapper = e.currentTarget.closest<HTMLElement>("[data-editor-mask-control]");
    const parent = wrapper?.parentElement;
    if (!parent || !Number.isFinite(zoom) || zoom <= 0) return;
    const container = parent.getBoundingClientRect();
    const toLocal = createLayerPointerMapper(
      containerRect,
      zoom,
      { x: container.left, y: container.top },
      perspective,
    );
    const initial = { ...mask };
    const start = toLocal({ x: e.clientX, y: e.clientY });
    onMouseDown?.();
    setMouseEventListener((event) => {
      const point = toLocal({ x: event.clientX, y: event.clientY });
      onChange(
        updateMaskGeometry(
          initial,
          containerRect,
          {
            x: point.x - start.x,
            y: point.y - start.y,
          },
          direction,
        ),
      );
    }, onMouseUp);
  }

  return (
    <div
      data-editor-mask-control=""
      className={styles.mask_control_wrapper}
      style={{
        top: containerRect.top * zoom,
        left: containerRect.left * zoom,
        width: containerRect.width * zoom,
        height: containerRect.height * zoom,
        transform: `rotate(${containerRect.angle}deg) ${matrix3d || ""}`,
      }}
    >
      <div
        className={styles.mask_control}
        style={{
          top: mask.top * zoom,
          left: mask.left * zoom,
          width: mask.width * zoom,
          height: mask.height * zoom,
        }}
        onMouseDown={(e) => handleGesture(e)}
      >
        <div className={styles.points}>
          {projectionDirections.map((direction, index) => (
            <span
              key={direction}
              data-editor-mask-resize={direction}
              className={styles.point_item}
              style={{
                left: corners[index].x * zoom - controlTokens.border,
                top: corners[index].y * zoom - controlTokens.border,
                width: controlTokens.corner * 2,
                height: controlTokens.corner * 2,
                transform: "translate(-50%, -50%)",
                cursor: projectionCursor("mask", direction),
              }}
              onMouseDown={(e) => {
                handleGesture(e, direction);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
