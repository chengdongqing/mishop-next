import { useShallow } from "zustand/react/shallow";
import {
  useEditor,
  selectArtworkSize,
  useEditorActions,
} from "@pod/contexts/artwork/ArtworkEditorContext";
import { useLayoutEffect, useRef } from "react";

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
    if (
      artworkZoomInitialized.current !== artworkId &&
      containerSize?.width &&
      artworkSize?.width
    ) {
      setZoom(Math.min((containerSize.width * 0.8) / artworkSize.width, 1.2));
      artworkZoomInitialized.current = artworkId;
    }
  }, [containerSize, artworkSize, artworkId, setZoom]);
}
