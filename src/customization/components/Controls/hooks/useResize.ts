/* Copyright https://github.com/DanteCoder/react-resizableBox */

import { getEventCoordinates } from "@pod/utils/document.ts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DeltaPos,
  DeltaSize,
  OnResizeEndHandler,
  OnResizeHandler,
  OnResizeMouseDown,
  OnResizeStartHandler,
  ResizeHandlerType,
  StylePos,
  StyleRot,
  StyleSize,
} from "../types";
import { captureClick } from "../utils";
import { resizeRectByDelta } from "render-lattice/editor";

interface UseResizeProps {
  styles: StylePos & StyleSize & StyleRot;
  scale: number;
  minWidth: number;
  minHeight: number;
  aspectRatio: number | boolean;
  onResizeStart?: OnResizeStartHandler;
  onResize?: OnResizeHandler;
  onResizeEnd?: OnResizeEndHandler;
}

const useResize = (props: UseResizeProps): [OnResizeMouseDown, boolean] => {
  const { styles, scale, minWidth, minHeight } = props;
  const isMouseDown = useRef(false);
  const isResizing = useRef(false);
  const handlerType = useRef<ResizeHandlerType>("n");
  const startMousePos = useRef({ x: 0, y: 0 });
  const startStyle = useRef(styles);
  const prevStyle = useRef<StylePos & StyleSize>(styles);
  const stylesTotalDelta = useRef<DeltaPos & DeltaSize>({
    x: 0,
    y: 0,
    w: 0,
    h: 0,
  });

  const disposeGesture = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      disposeGesture.current?.();
    },
    [],
  );

  const [_isResizing, setIsResizing] = useState(false);

  const aspectRatio = useMemo(() => {
    if (typeof props.aspectRatio === "boolean") return props.aspectRatio;
    if (props.aspectRatio === 0) return false;
    return props.aspectRatio;
  }, [props.aspectRatio]);

  const onMouseDown: OnResizeMouseDown = useCallback(
    (e, type) => {
      disposeGesture.current?.();
      isMouseDown.current = true;
      handlerType.current = type;
      startMousePos.current = getEventCoordinates(e);

      startStyle.current = styles;
      prevStyle.current = styles;

      stylesTotalDelta.current = { x: 0, y: 0, w: 0, h: 0 };

      const onMouseMove = (e: MouseEvent | TouchEvent) => {
        if (!isMouseDown.current) return;
        if (e.cancelable) e.preventDefault();
        e.stopImmediatePropagation();
        const { x: clientX, y: clientY } = getEventCoordinates(e);

        if (!isResizing.current) {
          captureClick();
          props.onResizeStart?.();
        }
        isResizing.current = true;
        setIsResizing(true);

        const mouseDelta = {
          x: (clientX - startMousePos.current.x) / scale,
          y: (clientY - startMousePos.current.y) / scale,
        };

        const newStyle = getNewStyle(
          handlerType.current,
          startStyle.current,
          mouseDelta,
          minWidth,
          minHeight,
          aspectRatio || e.shiftKey,
          e.altKey,
        );

        const stylesDelta: DeltaPos & DeltaSize = {
          x: newStyle.left - prevStyle.current.left,
          y: newStyle.top - prevStyle.current.top,
          w: newStyle.width - prevStyle.current.width,
          h: newStyle.height - prevStyle.current.height,
        };

        prevStyle.current = newStyle;

        stylesTotalDelta.current = {
          x: newStyle.left - startStyle.current.left,
          y: newStyle.top - startStyle.current.top,
          w: newStyle.width - startStyle.current.width,
          h: newStyle.height - startStyle.current.height,
        };

        props.onResize?.({
          style: newStyle,
          delta: stylesDelta,
          totalDelta: stylesTotalDelta.current,
          nativeEvent: e,
        });
      };

      const onMouseUp = (e: MouseEvent | TouchEvent) => {
        if (!isMouseDown.current) return;
        disposeGesture.current?.();
        if (isResizing.current)
          props.onResizeEnd?.({
            style: prevStyle.current,
            totalDelta: stylesTotalDelta.current,
            nativeEvent: e,
          });
        isMouseDown.current = false;
        isResizing.current = false;
        setIsResizing(false);
        document.body.style.cursor = "auto";
      };

      disposeGesture.current = () => {
        document.removeEventListener("mousemove", onMouseMove);
        document.removeEventListener("mouseup", onMouseUp);
        document.removeEventListener("touchmove", onMouseMove);
        document.removeEventListener("touchend", onMouseUp);
        document.removeEventListener("touchcancel", onMouseUp);
        disposeGesture.current = null;
        document.body.style.cursor = "auto";
      };
      document.addEventListener("mouseup", onMouseUp);
      document.addEventListener("mousemove", onMouseMove);
      document.addEventListener("touchend", onMouseUp);
      document.addEventListener("touchcancel", onMouseUp);
      document.addEventListener("touchmove", onMouseMove, { passive: false });
    },
    [aspectRatio, minHeight, minWidth, props, scale, styles],
  );

  return [onMouseDown, _isResizing];
};

const getNewStyle = (
  type: ResizeHandlerType,
  initStyle: StylePos & StyleSize & StyleRot,
  mouseDelta: DeltaPos,
  minWidth: number,
  minHeight: number,
  aspectRatio: number | boolean,
  symmetrical: boolean,
): StylePos & StyleSize => {
  const { left, top, width, height } = resizeRectByDelta(
    { ...initStyle, angle: initStyle.rotationDeg },
    type,
    mouseDelta,
    { minWidth, minHeight, aspectRatio, symmetric: symmetrical },
  );
  return { left, top, width, height };
};

export default useResize;
