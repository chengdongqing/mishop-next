"use client";

import { useLayoutEffect, useRef, useState, type RefObject, type PointerEvent } from "react";
import type { CodeAppearance } from "./syntax";

export const CODE_SCROLL_RAIL = 10;
type Axis = "vertical" | "horizontal";
type Metrics = {
  x: number;
  y: number;
  width: number;
  height: number;
  scrollWidth: number;
  scrollHeight: number;
};
const empty: Metrics = { x: 0, y: 0, width: 0, height: 0, scrollWidth: 0, scrollHeight: 0 };

function ScrollRail({
  axis,
  metrics,
  field,
  appearance,
  label,
  controls,
  top,
  left,
}: {
  axis: Axis;
  metrics: Metrics;
  field: RefObject<HTMLTextAreaElement | null>;
  appearance: CodeAppearance;
  label: string;
  controls: string;
  top: number;
  left: number;
}) {
  const vertical = axis === "vertical";
  const view = vertical ? metrics.height : metrics.width;
  const total = vertical ? metrics.scrollHeight : metrics.scrollWidth;
  const scroll = vertical ? metrics.y : metrics.x;
  const max = Math.max(0, total - view);
  const track = useRef<HTMLDivElement>(null);
  const drag = useRef<
    | {
        pointer: number;
        start: number;
        scroll: number;
        travel: number;
        max: number;
      }
    | undefined
  >(undefined);
  // Track size matches the textarea viewport, and minimum thumb size keeps
  // a very long document draggable even when its ratio would be tiny.
  const thumb = Math.min(view, Math.max(24, (view * view) / (total || 1)));
  const travel = Math.max(0, view - thumb);
  const position = max ? (scroll / max) * travel : 0;
  if (max <= 1 || view <= 0) return null;
  const setScroll = (next: number) => {
    const element = field.current;
    if (!element) return;
    if (vertical) element.scrollTop = Math.max(0, Math.min(max, next));
    else element.scrollLeft = Math.max(0, Math.min(max, next));
  };
  const coordinate = (event: PointerEvent) => (vertical ? event.clientY : event.clientX);
  return (
    <div
      ref={track}
      data-code-scrollbar={axis}
      role="scrollbar"
      aria-label={label}
      aria-controls={controls}
      aria-orientation={axis}
      aria-valuemin={0}
      aria-valuemax={Math.round(max)}
      aria-valuenow={Math.round(scroll)}
      tabIndex={0}
      className="absolute z-[2] touch-none select-none rounded-sm focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-[-1px] focus-visible:outline-current"
      style={{
        ...(vertical
          ? { top, bottom: CODE_SCROLL_RAIL, right: 0, width: CODE_SCROLL_RAIL }
          : { left, right: CODE_SCROLL_RAIL, bottom: 0, height: CODE_SCROLL_RAIL }),
        backgroundColor: appearance === "dark" ? "#22272f" : "#f1f3f5",
        color: appearance === "dark" ? "#8993a2" : "#7d8792",
      }}
      onPointerDown={(event) => {
        if (event.button !== 0 || !track.current) return;
        event.preventDefault();
        const box = track.current.getBoundingClientRect();
        const at = coordinate(event) - (vertical ? box.top : box.left);
        const onThumb = at >= position && at <= position + thumb;
        const next = onThumb
          ? scroll
          : travel
            ? Math.max(0, Math.min(max, ((at - thumb / 2) / travel) * max))
            : 0;
        if (!onThumb) setScroll(next);
        drag.current = {
          pointer: event.pointerId,
          start: coordinate(event),
          scroll: next,
          travel,
          max,
        };
        track.current.setPointerCapture(event.pointerId);
      }}
      onPointerMove={(event) => {
        const start = drag.current;
        if (!start || start.pointer !== event.pointerId || !start.travel) return;
        setScroll(start.scroll + ((coordinate(event) - start.start) / start.travel) * start.max);
      }}
      onPointerUp={(event) => {
        if (drag.current?.pointer === event.pointerId) drag.current = undefined;
        if (track.current?.hasPointerCapture(event.pointerId))
          track.current.releasePointerCapture(event.pointerId);
      }}
      onPointerCancel={() => {
        drag.current = undefined;
      }}
      onLostPointerCapture={() => {
        drag.current = undefined;
      }}
      onKeyDown={(event) => {
        const delta = (
          {
            ArrowUp: -32,
            ArrowLeft: -32,
            ArrowDown: 32,
            ArrowRight: 32,
            PageUp: -view,
            PageDown: view,
          } as Record<string, number>
        )[event.key];
        if (event.key === "Home") {
          event.preventDefault();
          setScroll(0);
        } else if (event.key === "End") {
          event.preventDefault();
          setScroll(max);
        } else if (delta !== undefined) {
          event.preventDefault();
          setScroll(scroll + delta);
        }
      }}
    >
      <div
        data-code-scroll-thumb={axis}
        className="absolute rounded-full transition-colors duration-150"
        style={{
          ...(vertical
            ? { top: position, height: thumb, left: 2, right: 2 }
            : { left: position, width: thumb, top: 2, bottom: 2 }),
          backgroundColor: appearance === "dark" ? "#606c7d" : "#b6c0cc",
        }}
      />
    </div>
  );
}

/** The textarea owns the scroll offsets. These rails only reflect its metrics
 * and forward dragging / keyboard moves to it, never scroll an outer wrapper.
 */
export default function CodeScrollbars({
  field,
  value,
  fontSize,
  appearance,
  controls,
  top,
  left,
  labels,
}: {
  field: RefObject<HTMLTextAreaElement | null>;
  value: string;
  fontSize: number;
  appearance: CodeAppearance;
  controls: string;
  top: number;
  left: number;
  labels: { vertical: string; horizontal: string };
}) {
  const [metrics, setMetrics] = useState<Metrics>(empty);
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const sync = () => {
      const next = {
        x: el.scrollLeft,
        y: el.scrollTop,
        width: el.clientWidth,
        height: el.clientHeight,
        scrollWidth: el.scrollWidth,
        scrollHeight: el.scrollHeight,
      };
      setMetrics((prev) =>
        Object.keys(next).every((key) => prev[key as keyof Metrics] === next[key as keyof Metrics])
          ? prev
          : next,
      );
    };
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    const observer = typeof ResizeObserver !== "undefined" ? new ResizeObserver(sync) : undefined;
    observer?.observe(el);
    return () => {
      el.removeEventListener("scroll", sync);
      observer?.disconnect();
    };
  }, [field, value, fontSize, left, top]);
  return (
    <>
      <ScrollRail
        axis="vertical"
        metrics={metrics}
        field={field}
        appearance={appearance}
        controls={controls}
        label={labels.vertical}
        top={top}
        left={left}
      />
      <ScrollRail
        axis="horizontal"
        metrics={metrics}
        field={field}
        appearance={appearance}
        controls={controls}
        label={labels.horizontal}
        top={top}
        left={left}
      />
    </>
  );
}
