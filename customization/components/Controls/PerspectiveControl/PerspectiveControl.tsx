import { IPerspectiveTransform } from "@pod/types/campaign";
import { BoundingRect } from "@pod/types/common";
import { setMouseEventListener } from "@pod/utils/document";
import { mockupHomography } from "@/modules/customization/native-mockup-perspective";
import { createLayerPointerMapper } from "../layer-pointer-geometry";
import React from "react";
import styles from "./PerspectiveControl.module.css";

interface PerspectiveControlProps {
  // 缩放系数
  zoom: number;
  // 3d变换坐标点信息
  transform: IPerspectiveTransform;
  // 容器位置和大小
  containerRect: BoundingRect;

  // 鼠标按下回调
  onMouseDown?(): void;

  // 鼠标松开回调
  onMouseUp?(): void;

  // 数据更新回调
  onChange(transform: IPerspectiveTransform): void;
}

/**
 * 透视编辑控件
 */
export function PerspectiveControl({
  zoom,
  transform,
  containerRect,
  onMouseDown,
  onMouseUp,
  onChange,
}: PerspectiveControlProps) {
  function handleDrag(
    e: React.MouseEvent<HTMLSpanElement>,
    direction: keyof IPerspectiveTransform,
  ) {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    const wrapper = e.currentTarget.closest<HTMLElement>("[data-editor-perspective-control]");
    const parent = wrapper?.parentElement;
    if (!parent || !Number.isFinite(zoom) || zoom <= 0) return;
    const bounds = parent.getBoundingClientRect();
    // The handles are already the projected target corners. Undo only canvas
    // translation, rotation and zoom, not the project's perspective warp.
    const toLocal = createLayerPointerMapper(containerRect, zoom, {
      x: bounds.left,
      y: bounds.top,
    });
    const start = toLocal({ x: e.clientX, y: e.clientY });
    const initial = { ...transform, [direction]: { ...transform[direction] } };
    onMouseDown?.();

    setMouseEventListener((event) => {
      const point = toLocal({ x: event.clientX, y: event.clientY });
      const next = {
        ...initial,
        [direction]: {
          x: initial[direction].x + point.x - start.x,
          y: initial[direction].y + point.y - start.y,
        },
      };
      // Keep the last valid quadrilateral when a corner crosses an edge or
      // reaches the projective horizon; a subsequent valid move still works.
      try {
        mockupHomography(containerRect.width, containerRect.height, next);
      } catch {
        return;
      }
      onChange(next);
    }, onMouseUp);
  }

  return (
    <div
      data-editor-perspective-control=""
      className={styles.perspective_control}
      style={{
        top: containerRect.top * zoom,
        left: containerRect.left * zoom,
        width: containerRect.width * zoom,
        height: containerRect.height * zoom,
        transform: `rotate(${containerRect.angle}deg)`,
      }}
    >
      <div className={styles.points}>
        {(["tr", "br", "bl", "tl"] as const).map((direction) => {
          const top =
            (transform?.[direction]?.y ?? (direction.includes("t") ? 0 : containerRect.height)) *
            zoom;
          const left =
            (transform?.[direction]?.x ?? (direction.includes("l") ? 0 : containerRect.width)) *
            zoom;

          return (
            <span
              key={direction}
              style={{ top, left }}
              data-editor-perspective-point={direction}
              className={styles.point_item}
              onMouseDown={(e) => {
                handleDrag(e, direction);
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
