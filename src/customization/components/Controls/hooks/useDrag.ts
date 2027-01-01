import { getEventCoordinates } from "@pod/utils/document.ts";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  DeltaPos,
  OnDragEndHandler,
  OnDragHandler,
  OnDragMouseDown,
  OnDragStartHandler,
  StylePos,
} from "../types";
import { captureClick } from "../utils";
import { moveRectByDelta } from "render-lattice/editor";

interface UseDragProps {
  styles: StylePos;
  scale: number;
  onDragStart?: OnDragStartHandler;
  onDrag?: OnDragHandler;
  onDragEnd?: OnDragEndHandler;
}

const useDrag = (props: UseDragProps): [OnDragMouseDown, boolean] => {
  const { styles, scale } = props;
  const isMouseDown = useRef(false);
  const isDragging = useRef(false);
  const startMousePos = useRef({ x: 0, y: 0 });
  const prevMousePos = useRef({ x: 0, y: 0 });
  const startStyles = useRef(styles);
  const newStyle = useRef(styles);
  const totalPosDelta = useRef<DeltaPos>({ x: 0, y: 0 });

  const disposeGesture = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      disposeGesture.current?.();
    },
    [],
  );

  const [_isDragging, setIsDragging] = useState(false);

  const onMouseDown: OnDragMouseDown = useCallback(
    (e) => {
      disposeGesture.current?.();
      isMouseDown.current = true;
      startMousePos.current = getEventCoordinates(e);
      prevMousePos.current = startMousePos.current;

      startStyles.current = props.styles;
      newStyle.current = startStyles.current;

      totalPosDelta.current = { x: 0, y: 0 };

      let frame = 0;
      let pending: MouseEvent | TouchEvent | null = null;
      const applyMove = (e: MouseEvent | TouchEvent) => {
        const { x: clientX, y: clientY } = getEventCoordinates(e);
        const mouseDelta = {
          x: (clientX - prevMousePos.current.x) / scale,
          y: (clientY - prevMousePos.current.y) / scale,
        };
        prevMousePos.current = { x: clientX, y: clientY };
        totalPosDelta.current = {
          x: (clientX - startMousePos.current.x) / scale,
          y: (clientY - startMousePos.current.y) / scale,
        };
        const next = moveRectByDelta(startStyles.current, totalPosDelta.current);
        if (next.left === newStyle.current.left && next.top === newStyle.current.top) return;
        newStyle.current = next;
        props.onDrag?.({
          style: next,
          delta: mouseDelta,
          totalDelta: totalPosDelta.current,
          nativeEvent: e,
        });
      };
      const flush = () => {
        frame = 0;
        if (!pending || !isMouseDown.current) return;
        const next = pending;
        pending = null;
        applyMove(next);
        frame = requestAnimationFrame(flush);
      };
      const onMouseMove = (e: MouseEvent | TouchEvent) => {
        if (!isMouseDown.current) return;
        if (e.cancelable) e.preventDefault();
        e.stopImmediatePropagation();
        if (!isDragging.current) {
          captureClick();
          props.onDragStart?.();
          isDragging.current = true;
          setIsDragging(true);
        }
        // Apply the leading sample immediately; only additional high-frequency
        // samples within this display frame are merged. The release flushes
        // the exact final pending sample before committing undo/history.
        if (!frame) {
          applyMove(e);
          frame = requestAnimationFrame(flush);
        } else pending = e;
      };

      const onMouseUp = (e: MouseEvent | TouchEvent) => {
        if (!isMouseDown.current) return;
        if (pending) {
          const next = pending;
          pending = null;
          applyMove(next);
        }
        disposeGesture.current?.();
        if (isDragging.current)
          props.onDragEnd?.({
            style: newStyle.current,
            totalDelta: totalPosDelta.current,
            nativeEvent: e,
          });
        isMouseDown.current = false;
        isDragging.current = false;
        setIsDragging(false);
        document.body.style.cursor = "auto";
      };

      disposeGesture.current = () => {
        cancelAnimationFrame(frame);
        frame = 0;
        pending = null;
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
    [props, scale],
  );

  return [onMouseDown, _isDragging];
};

export default useDrag;
