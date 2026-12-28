import { LayerEmitValues } from "@pod/contexts/front/FormContext";
import useFormItems from "@pod/hooks/artwork/useFormItems";
import { IArtwork } from "@pod/types/artwork";
import filterFormGroups from "@pod/utils/artwork/filterFormGroups";
import { EventEmitter } from "ahooks/lib/useEventEmitter";
import type { CSSProperties } from "react";
import { useMemo } from "react";

export function useComputedStates(
  artworks: IArtwork[],
  currentArtworkId: number | null,
  currentTemplateId: number | null,
  direction: NonNullable<CSSProperties["direction"]>,
  emitter: EventEmitter<LayerEmitValues>,
) {
  const currentArtwork = useMemo(() => {
    if (!currentArtworkId) {
      return null;
    }

    return (
      artworks.find((artwork) => {
        return artwork.id === currentArtworkId;
      }) || null
    );
  }, [artworks, currentArtworkId]);

  const templates = currentArtwork?.templates || [];

  const currentTemplate = useMemo(() => {
    if (!currentTemplateId) {
      return null;
    }

    return (
      templates.find((item) => {
        return item.id === currentTemplateId;
      }) || null
    );
  }, [templates, currentTemplateId]);

  const layers = useMemo(() => {
    return currentTemplate?.layers || [];
  }, [currentTemplate]);

  const [{ formGroups }] = useFormItems(currentArtwork, layers, false, direction, emitter);

  const filteredGroups = filterFormGroups(formGroups);

  return {
    currentArtwork,
    templates,
    currentTemplate,
    layers,
    formGroups,
    filteredGroups,
  };
}
