import { useCampaignComputedContext } from "@pod/contexts/campaign/CampaignComputedContext";
import { ICampaignLayer } from "@pod/types/campaign";
import { useReactive } from "ahooks";
import { cloneDeep } from "lodash";
import { createContext, PropsWithChildren, useContext, useEffect, useMemo } from "react";

interface ContextDescriptor {
  layers: ICampaignLayer[];
  currentLayerId: number | null;
  backgroundColor?: string;
  zoom: number;
  showGrid: boolean;
  previewArtwork: boolean;
}

const Context = createContext<{ value: ContextDescriptor } | null>(null);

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
}

export const MockupEditorContext = ({
  backgroundColor,
  layers,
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
    previewArtwork: true,
  });

  const { artworks } = useCampaignComputedContext();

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

  return <Context value={{ value: contextValue }}>{children}</Context>;
};
