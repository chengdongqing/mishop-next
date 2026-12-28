"use client";

import { useLayoutEffect, useRef } from "react";

/** Fit exact numeric text into the available content width. Keep the normal
 * inherited type size whenever possible; when even the legible minimum
 * cannot fit, wrap the intact value rather than clipping or rounding it. */
export function FitNumeric({
  value,
  minSize = 12,
  className = "",
}: {
  value: string | number;
  minSize?: number;
  className?: string;
}) {
  const root = useRef<HTMLSpanElement>(null),
    text = useRef<HTMLSpanElement>(null);
  const full = String(value);
  useLayoutEffect(() => {
    const outer = root.current,
      inner = text.current;
    if (!outer || !inner) return;
    let alive = true;
    function measure() {
      if (!alive || !outer || !inner || outer.clientWidth === 0) return;
      const normal = Number.parseFloat(getComputedStyle(outer).fontSize);
      if (!Number.isFinite(normal)) return;
      inner.style.fontSize = normal + "px";
      inner.style.whiteSpace = "nowrap";
      inner.style.maxWidth = "none";
      const minimum = Math.min(normal, minSize),
        available = Math.max(1, outer.clientWidth - 1);
      if (inner.getBoundingClientRect().width <= available) return;
      inner.style.fontSize = minimum + "px";
      if (inner.getBoundingClientRect().width > available) {
        inner.style.whiteSpace = "normal";
        inner.style.maxWidth = "100%";
        return;
      }
      let low = minimum,
        high = normal;
      for (let i = 0; i < 9; i++) {
        const mid = (high + low) / 2;
        inner.style.fontSize = mid + "px";
        if (inner.getBoundingClientRect().width <= available) low = mid;
        else high = mid;
      }
      inner.style.fontSize = Math.floor(low * 10) / 10 + "px";
    }
    measure();
    const observer =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : undefined;
    observer?.observe(outer);
    window.addEventListener("resize", measure);
    void document.fonts?.ready.then(measure);
    return () => {
      alive = false;
      observer?.disconnect();
      window.removeEventListener("resize", measure);
    };
  }, [full, minSize]);
  return (
    <span
      ref={root}
      title={full}
      className={"block min-w-0 max-w-full " + className}
      data-fit-numeric
    >
      <span
        ref={text}
        className="inline-block align-baseline tabular-nums [overflow-wrap:anywhere]"
      >
        {full}
      </span>
    </span>
  );
}
