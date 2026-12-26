import {
  useEditor,
  useEditorApi,
  useEditorActions,
  selectLayers,
  selectArtworkSize,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import type { IArtworkLayer } from "@pod/types/artwork";
import type { BoundingRect } from "@pod/types/common";
import { useMemoizedFn } from "ahooks";
import { SmartGuideLines, useGuideCleanup } from "@pod/components/EditorWorkspace/EditorGridGuides";
import {
  getAlignmentBounds,
  snapAlignment,
} from "@pod/components/EditorWorkspace/smart-guide-geometry";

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
  useGuideCleanup(clearSmartGuides, enabled);
  return <SmartGuideLines guides={guides} enabled={enabled} />;
}
