import { CanvasContext, useCanvasControl } from "../../ArtworkCanvas/interaction";
import { useContext } from "react";
import { calculateTransformOrigin } from "@pod/features/(admin)/artwork-editor/artwork-canvas/utils";
import { BoundingRect, OriginX } from "@pod/types/common";
import { calculateCosSinValues } from "@pod/utils/geometry";
import clsx from "clsx";
import { useRef } from "react";
import useDrag from "../hooks/useDrag";
import useKeyboardControl from "../hooks/useKeyboardControl";
import useResize from "../hooks/useResize";
import useRotate from "../hooks/useRotate";
import { ResizeHandlerType } from "../types";
import { LEFT_MOUSE_BUTTON, RESIZE_CURSOR_MAP, RESIZE_DIRECTIONS } from "../utils";
import styles from "./RectControl.module.css";

interface TextRectControlProps {
  // 位置和大小
  rect: BoundingRect;
  // 缩放系数
  zoom: number;
  // 是否可缩放
  resizeable?: boolean;
  // 是否可旋转
  rotatable?: boolean;
  // 边框颜色
  borderColor?: string;
  // 是否显示度数
  showDegrees?: boolean;
  // 标识文字
  label?: string;
  // 对齐方式
  textAlign?: OriginX;

  // 鼠标按下回调
  onMouseDown?: () => void;
  // 鼠标松开回调
  onMouseUp?: () => void;
  constrainDrag?: (rect: BoundingRect) => BoundingRect;
  // 缩放时回调
  onResizing?: (rect: BoundingRect) => void;
  //数据更新回调
  onChange: (rect: BoundingRect) => void;
}

/**
 * 平移/缩放/旋转 控件
 */
export function TextRectControl({
  rect,
  zoom,
  resizeable = true,
  rotatable = true,
  borderColor,
  showDegrees = true,
  label,
  textAlign,
  onMouseDown,
  onMouseUp,
  constrainDrag,
  onResizing,
  onChange,
}: TextRectControlProps) {
  const controlRef = useRef<HTMLDivElement | null>(null);

  const [handleDragMouseDown] = useDrag({
    styles: {
      left: rect.left,
      top: rect.top,
    },
    scale: zoom,
    onDragStart: onMouseDown,
    onDrag(e) {
      const proposedRect = { ...rect, ...e.style };
      const newRect = constrainDrag?.(proposedRect) ?? proposedRect;

      onChange(newRect);
    },
    onDragEnd: onMouseUp,
  });

  function getLeftTop() {
    switch (textAlign) {
      case "left":
        return {
          left: rect.left,
          top: rect.top - rect.height / 2,
        };
      case "right":
        return {
          left: rect.left - rect.width,
          top: rect.top - rect.height / 2,
        };
      default:
        return {
          left: rect.left - rect.width / 2,
          top: rect.top - rect.height / 2,
        };
    }
  }

  const [handleResizeMouseDown] = useResize({
    styles: {
      ...getLeftTop(),
      width: rect.width,
      height: rect.height,
      rotationDeg: rect.angle,
    },
    scale: zoom,
    minHeight: 10,
    minWidth: 10,
    aspectRatio: true,
    onResizeStart: onMouseDown,
    onResize(e) {
      const newRect = {
        ...rect,
        ...e.style,
      };
      switch (textAlign) {
        case "left":
          newRect.top += newRect.height / 2;
          break;
        case "right":
          newRect.left += newRect.width;
          newRect.top += newRect.height / 2;
          break;
        default:
          newRect.left += newRect.width / 2;
          newRect.top += newRect.height / 2;
      }

      onResizing?.(newRect);
      onChange(newRect);
    },
    onResizeEnd: onMouseUp,
  });
  const surface = useContext(CanvasContext);
  const [handleRotateMouseDown] = useRotate({
    styles: {
      left: rect.left,
      top: rect.top,
      width: rect.width,
      height: rect.height,
      rotationDeg: rect.angle,
    },
    getCenter: () => surface?.center,
    resizableRef: controlRef,
    snapAngle: 0.1,
    onRotateStart: onMouseDown,
    onRotate(e) {
      // 获取新的旋转角度，并确保在 -180 到 180 之间
      let newAngle = e.style.rotationDeg;
      newAngle = ((newAngle + 180) % 360) - 180;

      // 根据 textAlign 计算局部偏移量
      let dx = 0;
      if (textAlign === "left") {
        dx = rect.width / 2;
      } else if (textAlign === "right") {
        dx = -rect.width / 2;
      }

      const oldTheta = calculateCosSinValues(rect.angle);
      const newTheta = calculateCosSinValues(newAngle);
      // 计算旋转前后偏移向量（这里 dy 始终为 0）
      const offsetBefore = {
        x: dx * oldTheta.cosTheta,
        y: dx * oldTheta.sinTheta,
      };
      const offsetAfter = {
        x: dx * newTheta.cosTheta,
        y: dx * newTheta.sinTheta,
      };

      // 计算需要调整的差值
      const deltaX = offsetBefore.x - offsetAfter.x;
      const deltaY = offsetBefore.y - offsetAfter.y;

      // 更新 rect 的位置和角度
      onChange({
        ...rect,
        left: rect.left + deltaX,
        top: rect.top + deltaY,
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
    onMoving: onChange,
  });

  // 基础参数
  const width = rect.width * zoom,
    height = rect.height * zoom,
    left = rect.left * zoom,
    top = rect.top * zoom,
    angle = rect.angle;

  // 偏移量
  let translateX = left - width / 2;
  const translateY = top - height / 2;
  if (textAlign === "left") {
    translateX = left;
  } else if (textAlign === "right") {
    translateX = left - width;
  }

  const canvasControl = useCanvasControl({
    rect,
    resizeable,
    rotatable,
    borderColor,
    showDegrees,
    label: typeof label === "string" ? label : undefined,
    textAlign: textAlign ?? "center",
    showSize: true,
    drag: handleDragMouseDown,
    resize: handleResizeMouseDown,
    rotate: handleRotateMouseDown,
  });
  if (canvasControl) return null;
  return (
    <div
      ref={controlRef}
      className={styles.rect_control}
      style={{
        width,
        height,
        borderColor,
        transform: `translate(${translateX}px, ${translateY}px) rotate(${angle}deg)`,
        transformOrigin: calculateTransformOrigin(textAlign),
      }}
      onMouseDown={(e) => {
        if (e.button !== LEFT_MOUSE_BUTTON) return;
        e.preventDefault();
        handleDragMouseDown(e.nativeEvent);
      }}
    >
      {/* 标识文字 */}
      {label && <div className={clsx(styles.label, "text-ellipsis")}>{label}</div>}
      {/* 角度标识 */}
      {rotatable && showDegrees && <div className={styles.angle}>{Math.round(angle)}deg</div>}
      {/* 宽高标识 */}
      <div className={styles.size}>
        {Math.round(rect.width)}x{Math.round(rect.height)}
      </div>
      {/* 水平和垂直轴线 */}
      <div className={clsx(styles.axis, styles.x)} />
      <div className={clsx(styles.axis, styles.y)} />
      {/* 旋转控件 */}
      {rotatable && (
        <>
          <div
            className={styles.stick_rotate}
            onMouseDown={(e) => {
              if (e.button !== LEFT_MOUSE_BUTTON) return;
              e.preventDefault();
              document.body.style.cursor = "ew-resize";
              handleRotateMouseDown(e.nativeEvent);
            }}
          />
          <div className={styles.stick_handle} style={{ backgroundColor: borderColor }} />
        </>
      )}
      {/* 缩放控件 */}
      {resizeable && (
        <div className={styles.points}>
          {RESIZE_DIRECTIONS.map((direction) => (
            <div
              key={direction}
              className={styles.point_item}
              onMouseDown={(e) => {
                if (e.button !== LEFT_MOUSE_BUTTON) return;
                e.preventDefault();
                document.body.style.cursor = RESIZE_CURSOR_MAP[direction];
                handleResizeMouseDown(e.nativeEvent, direction as ResizeHandlerType);
              }}
            />
          ))}
        </div>
      )}
    </div>
  );
}
