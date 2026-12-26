"use no memo";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import { Size } from "@pod/types/common";
import { useEffect, useRef } from "react";

export function useInitialZoom(
  containerSize: Size | undefined,
  currentImageSize: Size | undefined,
) {
  const context = useMockupEditorContext().value;

  const hasZoomInitialed = useRef(false);

  useEffect(() => {
    if (!hasZoomInitialed.current && containerSize?.width && currentImageSize?.width) {
      context.zoom = Math.min((containerSize.width * 0.8) / currentImageSize.width, 1.2);
      hasZoomInitialed.current = true;
    }
  }, [containerSize, currentImageSize]);
}
