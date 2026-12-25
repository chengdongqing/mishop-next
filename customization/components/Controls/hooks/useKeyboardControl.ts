import { BoundingRect } from "@pod/types/common";
import { hasInputFocused } from "@pod/utils/document";
import { useEffect, useRef } from "react";
import { useLatest } from "ahooks";
const directions: Record<string, [number, number]> = {
  ArrowLeft: [-1, 0],
  ArrowRight: [1, 0],
  ArrowUp: [0, -1],
  ArrowDown: [0, 1],
};
/** Move the selected canvas layer with arrows; Shift moves ten pixels. */
export default function useKeyboardControl(options: {
  rect: BoundingRect;
  step?: number;
  onKeyDown?(): void;
  onKeyup?(): void;
  onMoving?(rect: BoundingRect): void;
}) {
  const latest = useLatest(options);
  const moving = useRef(false);
  useEffect(() => {
    function keydown(e: KeyboardEvent) {
      const { rect, step = 1, onKeyDown, onMoving } = latest.current;
      const vector = directions[e.key];
      if (
        !rect ||
        !vector ||
        e.defaultPrevented ||
        e.isComposing ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        hasInputFocused()
      )
        return;
      e.preventDefault();
      onKeyDown?.();
      moving.current = true;
      const distance = step * (e.shiftKey ? 10 : 1);
      onMoving?.({
        ...rect,
        left: rect.left + vector[0] * distance,
        top: rect.top + vector[1] * distance,
      });
    }
    function keyup(e: KeyboardEvent) {
      if (!moving.current || !directions[e.key]) return;
      moving.current = false;
      latest.current.onKeyup?.();
    }
    document.addEventListener("keydown", keydown);
    document.addEventListener("keyup", keyup);
    return () => {
      document.removeEventListener("keydown", keydown);
      document.removeEventListener("keyup", keyup);
    };
  }, [latest]);
}
