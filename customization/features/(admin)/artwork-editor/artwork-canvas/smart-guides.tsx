import {
  useEditor,
  useEditorApi,
  useEditorActions,
  selectLayers,
  selectArtworkSize,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect, Size } from "@pod/types/common";
import { useMemoizedFn } from "ahooks";
import { useEffect, useId } from "react";
import { getAlignmentBounds, snapAlignment } from "./smart-guide-geometry";

const renderedTypes = new Set(["image", "text", "paragraph", "color", "calendar", "neon"]);

export function useClearSmartGuides() {
  const { setGuides } = useEditorActions();
  return useMemoizedFn(() => setGuides([]));
}

export function useArtworkSmartGuides() {
  const api = useEditorApi();
  const clearSmartGuides = useClearSmartGuides();

  const snap = useMemoizedFn(
    (rect: BoundingRect, movingIds: number[], layer?: IArtworkLayer): BoundingRect => {
      const state = api.getState();
      const artworkSize = selectArtworkSize(state);
      const layers = selectLayers(state);
      const zoom = state.zoom;
      if (state.settings.smartGuides === false || !artworkSize) {
        clearSmartGuides();
        return rect;
      }
      const targetBounds = [
        {
          left: 0,
          top: 0,
          right: artworkSize.width,
          bottom: artworkSize.height,
        },
        ...layers
          .filter(
            (item) =>
              item.visible &&
              renderedTypes.has(item.type) &&
              (item.type !== "image" || !!item.url) &&
              !movingIds.includes(item.id),
          )
          .map((item) =>
            getAlignmentBounds(
              item.tools,
              item.type === "text" ? item.tools.textAlign || "center" : undefined,
            ),
          ),
      ];
      const { delta, guides } = snapAlignment(
        getAlignmentBounds(
          rect,
          layer?.type === "text" ? layer.tools.textAlign || "center" : undefined,
        ),
        targetBounds,
        zoom,
      );
      state.actions.setGuides(guides);
      return { ...rect, left: rect.left + delta.x, top: rect.top + delta.y };
    },
  );
  return snap;
}

export function SmartGuideOverlay() {
  const guides = useEditor((state) => state.guides);
  const clearSmartGuides = useClearSmartGuides();
  const enabled = useEditor((state) => state.settings.smartGuides !== false);
  useEffect(() => {
    if (!enabled) clearSmartGuides();
  }, [enabled, clearSmartGuides]);
  useEffect(() => {
    const events = ["blur", "mouseup", "touchend", "touchcancel"] as const;
    events.forEach((event) => window.addEventListener(event, clearSmartGuides, true));
    return () => {
      events.forEach((event) => window.removeEventListener(event, clearSmartGuides, true));
      clearSmartGuides();
    };
  }, [clearSmartGuides]);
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
          stroke="#ff4f86"
          strokeWidth={1}
          vectorEffect="non-scaling-stroke"
        />
      ))}
    </g>
  );
}

export function ArtworkGrid({ size, zoom }: { size: Size; zoom: number }) {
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
            stroke="#aaa"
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
            stroke="#aaa"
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
