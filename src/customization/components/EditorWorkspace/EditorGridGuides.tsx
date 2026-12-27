import type { Size } from "@pod/types/common";
import { useEffect, useId } from "react";
import type { AlignmentGuide } from "./smart-guide-geometry";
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
  const spacing = 25 / zoom;
  if (!Number.isFinite(spacing) || spacing <= 0) return null;
  return (
    <g pointerEvents="none" aria-hidden="true" data-artwork-grid="">
      <defs>
        <pattern id={`${id}-minor`} width={spacing} height={spacing} patternUnits="userSpaceOnUse">
          <path
            d={`M${spacing} 0H0V${spacing}`}
            fill="none"
            stroke="var(--editor-grid-color, #aaa)"
            strokeOpacity=".4"
            strokeDasharray={`${1 / zoom} ${2 / zoom}`}
            strokeWidth={1 / zoom}
          />
        </pattern>
        <pattern
          id={`${id}-major`}
          width={spacing * 4}
          height={spacing * 4}
          patternUnits="userSpaceOnUse"
        >
          <path
            d={`M${spacing * 4} 0H0V${spacing * 4}`}
            fill="none"
            stroke="var(--editor-grid-color, #aaa)"
            strokeOpacity=".7"
            strokeWidth={1 / zoom}
          />
        </pattern>
      </defs>
      <rect width={size.width} height={size.height} fill={`url(#${id}-minor)`} />
      <rect width={size.width} height={size.height} fill={`url(#${id}-major)`} />
    </g>
  );
}
