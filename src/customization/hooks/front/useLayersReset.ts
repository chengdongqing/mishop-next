import { IArtwork, IArtworkTemplate } from "@pod/types/artwork.ts";
import { cloneDeep } from "lodash";
import { useEffect, useRef } from "react";

export function useLayersReset(artwork: IArtwork | null, currentTemplate: IArtworkTemplate | null) {
  const originalArtwork = useRef<IArtwork | null>(null);

  useEffect(() => {
    if (artwork) {
      originalArtwork.current = cloneDeep(artwork);
    }
  }, [artwork]);

  useEffect(() => {
    if (currentTemplate) {
      const originalTemplate = originalArtwork.current!.templates.find(
        (item) => item.id === currentTemplate.id,
      )!;
      currentTemplate.layers = cloneDeep(originalTemplate.layers);
    }
  }, [currentTemplate]);
}
