import { CanvasContext, useCanvasControl } from "../../ArtworkCanvas/interaction";
import { useContext } from "react";
import { BoundingRect } from "@pod/types/common";
import clsx from "clsx";
import { ReactNode, useRef } from "react";
import useDrag from "../hooks/useDrag";
import useKeyboardControl from "../hooks/useKeyboardControl";
import useResize from "../hooks/useResize.ts";
import useRotate from "../hooks/useRotate";
import { ResizeHandlerType } from "../types";
import { LEFT_MOUSE_BUTTON, RESIZE_CURSOR_MAP, RESIZE_DIRECTIONS } from "../utils";
import { useTouchDrag, useTouchResize, useTouchRotate } from "./helpers";
import styles from "./RectControl.module.css";

interface RectControlProps {
  // 位置和大小
  rect: BoundingRect;
  // 缩放系数
  zoom?: number;
  // 3d矩阵参数
  matrix3d?: string | null;
  // 是否可缩放
  resizeable?: boolean;
  // 是否可旋转
  rotatable?: boolean;
  // 保持纵横比
  preserveAspectRatio?: boolean;
  // 边框颜色
  borderColor?: string;
  // 是否显示度数
  showDegrees?: boolean;
  // 是否显示宽高
  showSize?: boolean;
  // 标识文字
  label?: ReactNode;

  // 鼠标按下回调
  onMouseDown?: () => void;
  // 鼠标松开回调
  onMouseUp?: () => void;
  constrainDrag?: (rect: BoundingRect) => BoundingRect;
  // 缩放时回调
  onResizing?: (rect: BoundingRect) => void;
  // 拖动时回调
  onDragging?: (rect: BoundingRect) => void;
  // 旋转时回调
  onRotating?: (angle: number) => void;
  //数据更新回调
  onChange?: (rect: BoundingRect) => void;
}

/**
 * 平移/缩放/旋转 控件
 */
export function RectControl({
  rect,
  zoom = 1,
  matrix3d,
  resizeable = true,
  rotatable = true,
  preserveAspectRatio = true,
  borderColor,
  showDegrees = true,
  showSize = true,
  label,
  onMouseDown,
  onMouseUp,
  constrainDrag,
  onResizing,
  onDragging,
  onRotating,
  onChange,
}: RectControlProps) {
  "use no memo";
  const containerRef = useRef<HTMLDivElement | null>(null);

  const [handleDragStart] = useDrag({
    styles: {
      left: rect.left,
      top: rect.top,
    },
    scale: zoom,
    onDragStart: onMouseDown,
    onDrag(e) {
      const proposedRect = { ...rect, ...e.style };
      const newRect = constrainDrag?.(proposedRect) ?? proposedRect;

      onDragging?.(newRect);
      onChange?.(newRect);
    },
    onDragEnd: onMouseUp,
  });
  const [handleResizeStart] = useResize({
    styles: {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      rotationDeg: rect.angle,
    },
    scale: zoom,
    minHeight: 10,
    minWidth: 10,
    aspectRatio: preserveAspectRatio,
    onResizeStart: onMouseDown,
    onResize(e) {
      const newRect = {
        ...rect,
        ...e.style,
      };

      onResizing?.(newRect);
      onChange?.(newRect);
    },
    onResizeEnd: onMouseUp,
  });
  const surface = useContext(CanvasContext);
  const [handleRotateStart] = useRotate({
    styles: {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      rotationDeg: rect.angle,
    },
    getCenter: () => surface?.center,
    resizableRef: containerRef,
    snapAngle: 0.1,
    onRotateStart: onMouseDown,
    onRotate(e) {
      let newAngle = e.style.rotationDeg;
      // 保持在-180到180度之间
      newAngle = ((newAngle + 180) % 360) - 180;

      onRotating?.(newAngle);
      onChange?.({
        ...rect,
        angle: newAngle,
      });
    },
    onRotateEnd: onMouseUp,
  });

  /**
   * 支持键盘控制
   */
  useKeyboardControl({
    rect,
    onKeyDown: onMouseDown,
    onKeyup: onMouseUp,
    onMoving(rect) {
      onDragging?.(rect);
      onChange?.(rect);
    },
  });

  // 根据原点计算偏移，默认以左上角为原点
  let translateX = `${rect.left * zoom}px`,
    translateY = ` ${rect.top * zoom}px`;
  if (rect?.originX === "center" && rect.originY === "center") {
    translateX = `calc(-50% + ${rect.left * zoom}px)`;
    translateY = `calc(-50% + ${rect.top * zoom}px)`;
  }

  /**
   * 支持触摸事件
   * 不直接显式设置在元素上的原因：
   * react对于touch事件的监听默认采用被动监听的方式，无法支持e.preventDefault()，导致无法阻止页面滚动
   * 改为主动监听就不会有这个问题了
   */
  useTouchDrag(containerRef, handleDragStart);
  const rotateRef = useTouchRotate(handleRotateStart);
  const resizeRefs = useTouchResize(handleResizeStart);

  const canvasControl = useCanvasControl({
    rect,
    resizeable,
    rotatable,
    borderColor,
    showDegrees,
    label: typeof label === "string" ? label : undefined,
    showSize,
    drag: handleDragStart,
    resize: handleResizeStart,
    rotate: handleRotateStart,
  });
  if (canvasControl) return null;
  return (
    <div
      ref={containerRef}
      data-editor-rect-control=""
      className={styles.rect_control}
      style={{
        width: rect.width * zoom,
        height: rect.height * zoom,
        transform: `translate(${translateX}, ${translateY}) rotate(${rect.angle}deg) ${matrix3d || ""}`,
        borderColor,
      }}
      onMouseDown={(e) => {
        if (e.button !== LEFT_MOUSE_BUTTON) return;
        e.preventDefault();
        handleDragStart(e.nativeEvent);
      }}
    >
      {/* 标识文字 */}
      {label && <div className={clsx(styles.label, "text-ellipsis")}>{label}</div>}
      {/* 角度标识 */}
      {rotatable && showDegrees && <div className={styles.angle}>{Math.round(rect.angle)}deg</div>}
      {/* 宽高标识 */}
      {showSize && (
        <div className={styles.size}>
          {Math.round(rect.width)}x{Math.round(rect.height)}
        </div>
      )}
      {/* 水平和垂直轴线 */}
      <div className={clsx(styles.axis, styles.x)} />
      <div className={clsx(styles.axis, styles.y)} />
      {/* 旋转控件 */}
      {rotatable && (
        <>
          <div
            ref={rotateRef}
            className={styles.stick_rotate}
            data-editor-rotate=""
            onMouseDown={(e) => {
              if (e.button !== LEFT_MOUSE_BUTTON) return;
              e.preventDefault();
              document.body.style.cursor = "ew-resize";
              handleRotateStart(e.nativeEvent);
            }}
          />
          <div className={styles.stick_handle} style={{ backgroundColor: borderColor }} />
        </>
      )}
      {/* 缩放控件 */}
      {resizeable && (
        <div className={styles.points}>
          {RESIZE_DIRECTIONS.map((direction, index) => (
            <div
              key={direction}
              data-editor-resize={direction}
              className={styles.point_item}
              ref={(el) => {
                resizeRefs.current[index] = el;
              }}
              onMouseDown={(e) => {
                if (e.button !== LEFT_MOUSE_BUTTON) return;
                e.preventDefault();
                document.body.style.cursor = RESIZE_CURSOR_MAP[direction];
                handleResizeStart(e.nativeEvent, direction as ResizeHandlerType);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
