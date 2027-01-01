import type { Size } from "@pod/types/common";
import { useEffect, useId } from "react";
import type { AlignmentGuide } from "./smart-guide-geometry";
import { editorGrid } from "./editor-grid-paint";
export function useGuideCleanup(clear: () => void, enabled: boolean) {
  useEffect(() => {
    if (!enabled) clear();
  }, [enabled, clear]);
  useEffect(() => {
    const events = ["blur", "mouseup", "touchend", "touchcancel", "pointercancel"] as const;
    events.forEach((event) => window.addEventListener(event, clear, true));
    return () => {
      events.forEach((event) => window.removeEventListener(event, clear, true));
      clear();
    };
  }, [clear]);
}
export function SmartGuideLines({
  guides,
  enabled,
}: {
  guides: AlignmentGuide[];
  enabled: boolean;
}) {
  if (!enabled) return null;
  return (
    <g data-smart-guides="" pointerEvents="none" aria-hidden="true">
      {guides.map((guide) => (
        <line
          key={guide.axis}
          data-guide-axis={guide.axis}
          x1={guide.axis === "x" ? guide.position : guide.start}
          x2={guide.axis === "x" ? guide.position : guide.end}
          y1={guide.axis === "y" ? guide.position : guide.start}
          y2={guide.axis === "y" ? guide.position : guide.end}
          stroke="var(--editor-guide-color, #ff4f86)"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}
export function EditorGrid({ size, zoom }: { size: Size; zoom: number }) {
  const id = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  if (!Number.isFinite(zoom) || zoom <= 0) return null;
  return (
    <g pointerEvents="none" aria-hidden="true" data-artwork-grid="">
      <defs>
        {editorGrid.patterns.map((spec) => {
          const spacing = spec.spacing / zoom;
          return (
            <pattern
              key={spec.key}
              id={`${id}-${spec.key}`}
              width={spacing}
              height={spacing}
              patternUnits="userSpaceOnUse"
            >
              <path
                d={`M${spacing} 0H0V${spacing}`}
                fill="none"
                stroke={editorGrid.color}
                strokeOpacity={spec.opacity}
                strokeDasharray={
                  spec.dash.length ? spec.dash.map((dash) => dash / zoom).join(" ") : undefined
                }
                strokeWidth={editorGrid.lineWidth / zoom}
              />
            </pattern>
          );
        })}
      </defs>
      {editorGrid.patterns.map((spec) => (
        <rect
          key={spec.key}
          width={size.width}
          height={size.height}
          fill={`url(#${id}-${spec.key})`}
        />
      ))}
    </g>
  );
}
