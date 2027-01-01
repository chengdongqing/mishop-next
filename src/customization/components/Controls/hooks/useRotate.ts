import { NullableRef } from "@pod/types/common";
import { getEventCoordinates } from "@pod/utils/document.ts";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  DeltaRot,
  OnRotateEndHandler,
  OnRotateHandler,
  OnRotateMouseDown,
  OnRotateStartHandler,
  StylePos,
  StyleRot,
  StyleSize,
} from "../types";
import { captureClick } from "../utils";
import { rotateFromPointer } from "render-lattice/editor";

interface UseRotateProps {
  styles: StylePos & StyleSize & StyleRot;
  getCenter?: () => { x: number; y: number } | undefined;
  resizableRef: NullableRef<HTMLDivElement>;
  snapAngle: number | boolean;
  onRotateStart?: OnRotateStartHandler;
  onRotate?: OnRotateHandler;
  onRotateEnd?: OnRotateEndHandler;
}

const useRotate = (props: UseRotateProps): [OnRotateMouseDown, boolean] => {
  const { styles } = props;
  const isMouseDown = useRef(false);
  const isRotating = useRef(false);
  const resizableCenter = useRef({ x: 0, y: 0 });
  const startMousePos = useRef({ x: 0, y: 0 });
  const startStyles = useRef(styles);
  const newRotation = useRef(styles.rotationDeg);
  const prevRotation = useRef(styles.rotationDeg);
  const totalDelta = useRef<DeltaRot>({ deg: 0 });

  const disposeGesture = useRef<(() => void) | null>(null);
  useEffect(
    () => () => {
      disposeGesture.current?.();
    },
    [],
  );

  const [_isRotating, setIsRotating] = useState(false);

  const snapAngle = useMemo((): number | undefined => {
    if (typeof props.snapAngle === "boolean") return undefined;
    if (props.snapAngle === 0) return undefined;
    return props.snapAngle;
  }, [props.snapAngle]);

  const onMouseDown: OnRotateMouseDown = useCallback(
    (e) => {
      const center = props.getCenter?.();
      const clientRect = props.resizableRef.current?.getBoundingClientRect();
      if (!center && !clientRect) return;
      disposeGesture.current?.();
      isMouseDown.current = true;
      startMousePos.current = getEventCoordinates(e);
      startStyles.current = styles;
      prevRotation.current = styles.rotationDeg;
      totalDelta.current = { deg: 0 };

      if (center) resizableCenter.current = center;
      else if (clientRect)
        resizableCenter.current = {
          x: clientRect.x + clientRect.width / 2,
          y: clientRect.y + clientRect.height / 2,
        };

      const onMouseMove = (e: MouseEvent | TouchEvent) => {
        if (!isMouseDown.current) return;
        if (e.cancelable) e.preventDefault();
        e.stopImmediatePropagation();
        const { x: clientX, y: clientY } = getEventCoordinates(e);

        if (!isRotating.current) {
          captureClick();
          props.onRotateStart?.();
        }
        isRotating.current = true;
        setIsRotating(true);

        newRotation.current = rotateFromPointer(
          startStyles.current.rotationDeg,
          startMousePos.current,
          resizableCenter.current,
          { x: clientX, y: clientY },
          e.shiftKey ? snapAngle : undefined,
        );

        const delta = {
          deg: newRotation.current - prevRotation.current,
        };

        prevRotation.current = newRotation.current;

        totalDelta.current = {
          deg: newRotation.current - startStyles.current.rotationDeg,
        };

        props.onRotate?.({
          style: { rotationDeg: newRotation.current },
          delta,
          totalDelta: totalDelta.current,
          nativeEvent: e,
        });
      };

      const onMouseUp = (e: MouseEvent | TouchEvent) => {
        if (!isMouseDown.current) return;
        disposeGesture.current?.();
        if (isRotating.current)
          props.onRotateEnd?.({
            style: { rotationDeg: newRotation.current },
            totalDelta: totalDelta.current,
            nativeEvent: e,
          });
        isMouseDown.current = false;
        isRotating.current = false;
        setIsRotating(false);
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
    [props, styles, snapAngle],
  );

  return [onMouseDown, _isRotating];
};

export default useRotate;
