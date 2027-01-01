import { useShallow } from "zustand/react/shallow";
import {
  useEditor,
  selectArtworkSize,
  useEditorActions,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useLayoutEffect, useRef } from "react";
import {
  fitEditorZoom,
  INITIAL_MAX_ZOOM,
} from "@pod/components/Controls/ZoomControl/zoom-geometry";

/**
 * 初始化缩放比例
 */
export function useInitialZoom() {
  const artworkSize = useEditor(useShallow(selectArtworkSize));
  const containerSize = useEditor((state) => state.containerSize);
  const artworkId = useEditor((state) => state.artwork?.id);
  const { setZoom } = useEditorActions();

  const artworkZoomInitialized = useRef<number | undefined>(undefined);

  useLayoutEffect(() => {
    const zoom = fitEditorZoom(artworkSize, containerSize, INITIAL_MAX_ZOOM);
    if (artworkZoomInitialized.current !== artworkId && zoom !== undefined) {
      setZoom(zoom);
      artworkZoomInitialized.current = artworkId;
    }
  }, [containerSize, artworkSize, artworkId, setZoom]);
}
