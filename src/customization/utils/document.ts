import { Point } from "@pod/types/common.ts";

/**
 * 设置鼠标事件监听器
 *
 * @param handleMouseMove 处理鼠标按下后移动的函数
 * @param onMouseUp 当鼠标左键松开后触发的函数
 */
export function setMouseEventListener(
  handleMouseMove: (e: MouseEvent) => void,
  onMouseUp?: () => void,
) {
  function handleMouseUp() {
    document.removeEventListener("mousemove", handleMouseMove);
    document.removeEventListener("mouseup", handleMouseUp);

    onMouseUp?.();
  }

  document.addEventListener("mousemove", handleMouseMove);
  document.addEventListener("mouseup", handleMouseUp);
}

/**
 * 判断当前是否有输入框元素被聚焦
 */
export function hasInputFocused() {
  const activeElement = document.activeElement;
  return !!activeElement?.closest(
    "input, textarea, select, [contenteditable]:not([contenteditable=false]), [role=combobox], [role=textbox], [role=listbox], [role=menu]",
  );
}

/**
 * Returns the normalized x and y coordinates for mouse and touch events.
 */
export function getEventCoordinates(e: MouseEvent | TouchEvent): Point {
  if ("touches" in e) {
    const { clientX: x, clientY: y } = e.touches[0];
    return {
      x,
      y,
    };
  }

  return {
    x: e.clientX,
    y: e.clientY,
  };
}

/**
 * 根据窗口大小调整图片显示的大小
 */
export function adjustImageSize(imageW: number, imageH: number) {
  const scale = Math.min((window.innerWidth * 0.8) / imageW, (window.innerHeight * 0.8) / imageH);
  const targetW = Math.round(imageW * scale);
  const targetH = Math.round(imageH * scale);

  return { width: targetW, height: targetH };
}
