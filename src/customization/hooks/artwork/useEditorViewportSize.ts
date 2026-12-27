import { useLayoutEffect, useState, type RefObject } from "react";
import type { Size } from "@pod/types/common";

/** Measure synchronously on mount; subsequent resizing still uses the observer. */
export function useEditorViewportSize(ref: RefObject<HTMLElement | null>) {
  const [size, setSize] = useState<Size>();
  useLayoutEffect(() => {
    const element = ref.current;
    if (!element) return;
    const measure = () => {
      const width = element.clientWidth,
        height = element.clientHeight;
      setSize((current) =>
        current?.width === width && current?.height === height ? current : { width, height },
      );
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [ref]);
  return size;
}
