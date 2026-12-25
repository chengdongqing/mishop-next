import { BoundingRect, Position } from "@pod/types/common";
import { setMouseEventListener } from "@pod/utils/document";
import { useLatest } from "ahooks";
import React from "react";
import styles from "./MaskControl.module.css";

interface MaskControlProps {
  // 缩放系数
  zoom: number;
  // 3d矩阵参数
  matrix3d?: string | null;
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
  position,
  containerRect,
  onMouseDown,
  onMouseUp,
  onChange,
}: MaskControlProps) {
  const positionRef = useLatest(position);

  /**
   * 处理拖动事件
   */
  function handleDrag(e: React.MouseEvent<HTMLDivElement>) {
    // 如果是按下的右键则不处理
    if (e.button !== 0) {
      return;
    }
    e.stopPropagation();
    onMouseDown?.();

    let startX = e.clientX;
    let startY = e.clientY;

    function handleMouseMove(e: MouseEvent) {
      const offsetX = (e.clientX - startX) / zoom;
      const offsetY = (e.clientY - startY) / zoom;
      const newPosition = Object.assign({}, positionRef.current);

      const maskedLeft =
        (newPosition.left || 0) + containerRect.left + (offsetX - containerRect.left);
      const maskedTop = (newPosition.top || 0) + containerRect.top + (offsetY - containerRect.top);

      if (
        maskedLeft >= 0 &&
        maskedLeft <= containerRect.width - (newPosition.width ?? containerRect.width)
      ) {
        newPosition.left = maskedLeft;
      }
      if (
        maskedTop >= 0 &&
        maskedTop <= containerRect.height - (newPosition.height || containerRect.height)
      ) {
        newPosition.top = maskedTop;
      }

      onChange(newPosition);

      startX = e.clientX;
      startY = e.clientY;
    }

    setMouseEventListener(handleMouseMove, onMouseUp);
  }

  /**
   * 处理缩放事件
   */
  function handleResize(e: React.MouseEvent<HTMLSpanElement>, direction: string) {
    // 如果是按下的右键则不处理
    if (e.button !== 0) {
      return;
    }
    e.stopPropagation();
    onMouseDown?.();

    let startX = e.clientX;
    let startY = e.clientY;

    function handleMouseMove(e: MouseEvent) {
      const offsetX = (e.clientX - startX) / zoom;
      const offsetY = (e.clientY - startY) / zoom;
      const newPosition = Object.assign({}, positionRef.current);

      if (direction.includes("r")) {
        newPosition.width = (newPosition.width ?? containerRect.width) + offsetX;
      }
      if (direction.includes("l")) {
        newPosition.width = (newPosition.width ?? containerRect.width) - offsetX;
        newPosition.left = (newPosition.left ?? 0) + offsetX;
      }
      if (direction.includes("b")) {
        newPosition.height = (newPosition.height ?? containerRect.height) + offsetY;
      }
      if (direction.includes("t")) {
        newPosition.height = (newPosition.height ?? containerRect.height) - offsetY;
        newPosition.top = (newPosition.top ?? 0) + offsetY;
      }

      if (
        newPosition.width &&
        newPosition.width >= 20 &&
        newPosition.height &&
        newPosition.height >= 20 &&
        newPosition.width + (newPosition.left || 0) <= containerRect.width &&
        newPosition.height + (newPosition.top || 0) <= containerRect.height &&
        newPosition.left !== undefined &&
        newPosition.left >= 0 &&
        newPosition.top !== undefined &&
        newPosition.top >= 0
      ) {
        onChange(newPosition);
      }

      startX = e.clientX;
      startY = e.clientY;
    }

    setMouseEventListener(handleMouseMove, onMouseUp);
  }

  return (
    <div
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
          top: (position?.top ?? 0) * zoom,
          left: (position?.left ?? 0) * zoom,
          width: (position?.width ?? containerRect.width) * zoom,
          height: (position?.height ?? containerRect.height) * zoom,
        }}
        onMouseDown={handleDrag}
      >
        <div className={styles.points}>
          {["tr", "br", "bl", "tl"].map((direction) => (
            <span
              key={direction}
              className={styles.point_item}
              onMouseDown={(e) => {
                handleResize(e, direction);
              }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
