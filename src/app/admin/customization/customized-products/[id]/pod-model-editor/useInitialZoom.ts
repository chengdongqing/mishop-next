"use no memo";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { Size } from "@pod/types/common";
import { useEffect, useRef } from "react";
import {
  fitEditorZoom,
  INITIAL_MAX_ZOOM,
} from "@pod/components/Controls/ZoomControl/zoom-geometry";

export function useInitialZoom(
  containerSize: Size | undefined,
  currentImageSize: Size | undefined,
) {
  const context = useMockupEditorContext().value;

  const hasZoomInitialed = useRef(false);

  useEffect(() => {
    const zoom = fitEditorZoom(currentImageSize, containerSize, INITIAL_MAX_ZOOM);
    if (!hasZoomInitialed.current && zoom !== undefined) {
      context.zoom = zoom;
      hasZoomInitialed.current = true;
    }
  }, [containerSize, currentImageSize]);
}
