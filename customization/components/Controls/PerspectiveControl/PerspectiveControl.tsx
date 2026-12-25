import { IPerspectiveTransform } from "@pod/types/campaign";
import { BoundingRect } from "@pod/types/common";
import { setMouseEventListener } from "@pod/utils/document";
import { useLatest } from "ahooks";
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
  const transformRef = useLatest(transform);

  /**
   * 处理鼠标拖动事件
   */
  function handleDrag(e: React.MouseEvent<HTMLSpanElement>, direction: string) {
    // 如果是按下的右键则不处理
    if (e.button !== 0) {
      return;
    }
    e.stopPropagation();
    onMouseDown?.();

    // 初始坐标
    let startX = e.clientX;
    let startY = e.clientY;

    /**
     * 处理鼠标移动事件
     */
    function handleMouseMove(e: MouseEvent) {
      const offsetX = (e.clientX - startX) / zoom;
      const offsetY = (e.clientY - startY) / zoom;
      const newTransform = Object.assign({}, transformRef.current);

      switch (direction) {
        case "tr":
          newTransform.tr = {
            x: (newTransform.tr?.x || containerRect.width) + offsetX,
            y: (newTransform.tr?.y || 0) + offsetY,
          };
          break;
        case "tl":
          newTransform.tl = {
            x: (newTransform.tl?.x || 0) + offsetX,
            y: (newTransform.tl?.y || 0) + offsetY,
          };
          break;
        case "br":
          newTransform.br = {
            x: (newTransform.br?.x || containerRect.width) + offsetX,
            y: (newTransform.br?.y || containerRect.height) + offsetY,
          };
          break;
        case "bl":
          newTransform.bl = {
            x: (newTransform.bl?.x || 0) + offsetX,
            y: (newTransform.bl?.y || containerRect.height) + offsetY,
          };
      }

      onChange(newTransform);

      startX = e.clientX;
      startY = e.clientY;
    }

    setMouseEventListener(handleMouseMove, onMouseUp);
  }

  return (
    <div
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
            (transform?.[direction]?.y && transform?.[direction]?.y * zoom) ||
            (direction.includes("t") ? 0 : containerRect.height * zoom);
          const left =
            (transform?.[direction]?.x && transform?.[direction]?.x * zoom) ||
            (direction.includes("l") ? 0 : containerRect.width * zoom);

          return (
            <span
              key={direction}
              style={{ top, left }}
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
