"use no memo";
import { useMockupEditorContext } from "@pod/contexts/campaign/MockupEditorContext";
import type { Size } from "@pod/types/common";
import { useLayoutEffect, useRef } from "react";
import { fitEditorZoom } from "render-lattice/core";

/** Use the same container and fit calculation as Command+0. While the dialog
 * settles, follow measurement changes only if the user has not adjusted zoom. */
export function useInitialZoom(containerSize: Size | undefined, imageSize: Size | undefined) {
  const context = useMockupEditorContext().value;
  const initialized = useRef(false);
  const applied = useRef<number | undefined>(undefined);
  useLayoutEffect(() => {
    if (initialized.current) return;
    if (applied.current !== undefined && context.zoom !== applied.current) {
      initialized.current = true;
      return;
    }
    const zoom = fitEditorZoom(imageSize, containerSize);
    if (zoom === undefined) return;
    context.zoom = zoom;
    applied.current = zoom;
    const settle = setTimeout(() => {
      initialized.current = true;
    }, 250);
    return () => clearTimeout(settle);
  }, [containerSize, imageSize, context]);
}
