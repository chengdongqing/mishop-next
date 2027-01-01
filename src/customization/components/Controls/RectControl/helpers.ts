import { ResizeHandlerType } from "@pod/components/Controls/types";
import { RESIZE_DIRECTIONS } from "@pod/components/Controls/utils";
import { NullableRef } from "@pod/types/common";
import { useLatest } from "ahooks";
import { useEffect, useRef } from "react";

export function useTouchDrag(
  containerRef: NullableRef<HTMLDivElement>,
  handleDragStart: (e: TouchEvent) => void,
  enabled = true,
) {
  const handleDragMouseDownRef = useLatest(handleDragStart);

  useEffect(() => {
    if (!enabled) return;
    const el = containerRef.current;
    if (!el) return;

    const handleTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      handleDragMouseDownRef.current(e);
    };

    el.addEventListener("touchstart", handleTouchStart, { passive: false });

    return () => {
      el.removeEventListener("touchstart", handleTouchStart);
    };
  }, [containerRef, handleDragMouseDownRef, enabled]);
}

export function useTouchRotate(handleRotateStart: (event: TouchEvent) => void, enabled = true) {
  const rotateRef = useRef<HTMLDivElement | null>(null);
  const handleRotateMouseDownRef = useLatest(handleRotateStart);

  useEffect(() => {
    if (!enabled) return;
    const el = rotateRef.current;
    if (!el) return;

    const handleTouchStart = (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      handleRotateMouseDownRef.current(e);
    };

    el.addEventListener("touchstart", handleTouchStart, { passive: false });

    return () => {
      el.removeEventListener("touchstart", handleTouchStart);
    };
  }, [handleRotateMouseDownRef, enabled]);

  return rotateRef;
}

export function useTouchResize(
  handleResizeStart: (e: TouchEvent, direction: ResizeHandlerType) => void,
  enabled = true,
) {
  const resizeRefs = useRef<(HTMLDivElement | null)[]>([]);
  const handleResizeMouseDownRef = useLatest(handleResizeStart);

  useEffect(() => {
    if (!enabled) return;
    const refs = resizeRefs.current;

    const handleTouchStart = (direction: ResizeHandlerType) => (e: TouchEvent) => {
      e.preventDefault();
      e.stopPropagation();
      handleResizeMouseDownRef.current(e, direction);
    };

    const listeners = refs.flatMap((el, index) => {
      if (!el) return [];
      const direction = RESIZE_DIRECTIONS[index] as ResizeHandlerType;
      const handler = handleTouchStart(direction);
      el.addEventListener("touchstart", handler, { passive: false });
      return [{ el, handler }];
    });
    return () => {
      listeners.forEach(({ el, handler }) => el.removeEventListener("touchstart", handler));
    };
  }, [handleResizeMouseDownRef, enabled]);

  return resizeRefs;
}
