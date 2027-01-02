"use no memo";
import { useOptionalCampaignComputedContext } from "@pod/contexts/campaign/CampaignComputedContext";
import { ICampaignLayer } from "@pod/types/campaign";
import { useReactive } from "ahooks";
import { cloneDeep } from "lodash";
import { createContext, PropsWithChildren, useContext, useEffect, useMemo, useState } from "react";
import { createModelHistory } from "./model-history";
import { useCachedLayerStore } from "@pod/stores/campaign/cachedLayer";

interface ContextDescriptor {
  layers: ICampaignLayer[];
  currentLayerId: number | null;
  backgroundColor?: string;
  zoom: number;
  showGrid: boolean;
  smartGuides: boolean;
  previewArtwork: boolean;
  artworkUnavailableIds: number[];
}

const Context = createContext<{
  value: ContextDescriptor;
  history: ReturnType<typeof createModelHistory>;
  canUndo: boolean;
  canRedo: boolean;
} | null>(null);

export const useMockupEditorContext = () => {
  const context = useContext(Context);
  if (!context) {
    throw new Error(
      "useMockupEditorContext must be used within a children of <MockupEditorContext>",
    );
  }
  return context;
};

interface MockupEditorContextProps extends PropsWithChildren {
  backgroundColor?: string;
  layers?: ICampaignLayer[];
  sourceArtworks?: { id: number; preview_image: string }[];
}

export const MockupEditorContext = ({
  backgroundColor,
  layers,
  sourceArtworks,
  children,
}: MockupEditorContextProps) => {
  const clonedLayers = useMemo(() => {
    return (layers && cloneDeep(layers)) || [];
  }, [layers]);

  const contextValue = useReactive<ContextDescriptor>({
    backgroundColor,
    layers: clonedLayers,
    currentLayerId: null,
    zoom: 1,
    showGrid: true,
    smartGuides: true,
    previewArtwork: true,
    artworkUnavailableIds: [],
  });

  const [controls, setControls] = useState({ canUndo: false, canRedo: false });
  const [history] = useState(() =>
    createModelHistory(
      () => contextValue,
      (document, selection) => {
        const previousSelection = contextValue.currentLayerId;
        const previouslySelected = contextValue.layers.find(
          (layer) => layer.id === previousSelection,
        );
        const selected = document.layers.find((layer) => layer.id === selection);
        // Preserve an existing editing mode only if the restored selection and
        // its corresponding geometry are still valid.
        if (selected && selected.id === previousSelection && previouslySelected) {
          if (
            selected.mask_enabled &&
            previouslySelected.mask_editing &&
            !previouslySelected.sample_editing
          )
            selected.mask_editing = true;
          if (selected.perspective_enabled && previouslySelected.perspective_editing)
            selected.perspective_editing = true;
        }
        const store = useCachedLayerStore.getState();
        store.setCachedRect(null);
        store.setCachedMask(null);
        store.setCachedPerspective(null);
        store.setGuides([]);
        contextValue.layers = document.layers;
        contextValue.backgroundColor = document.backgroundColor;
        contextValue.currentLayerId = selected?.id ?? null;
      },
      (next) =>
        setControls((prev) =>
          prev.canUndo === next.canUndo && prev.canRedo === next.canRedo ? prev : next,
        ),
    ),
  );

  const legacy = useOptionalCampaignComputedContext();
  const artworks = sourceArtworks ?? legacy?.artworks ?? [];

  /**
   * 设计预览图更新后同步更新图层的预览图
   */
  useEffect(() => {
    if (!artworks.length) return;

    clonedLayers?.forEach((layer) => {
      if (layer.type === "print") {
        const artwork = layer.artwork_id
          ? artworks.find((artwork) => layer.artwork_id === artwork.id)
          : artworks[0];
        if (
          artwork &&
          layer.url !== artwork.preview_image &&
          (!layer.artwork_id || layer.artwork_id === artwork.id)
        ) {
          layer.url = artwork.preview_image;
        }
      }
    });
  }, [artworks]);

  return <Context value={{ value: contextValue, history, ...controls }}>{children}</Context>;
};
