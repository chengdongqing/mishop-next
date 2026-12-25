import { CustomizationInformation } from "@pod/hooks/front/usePreviewJson";
import { PreviewButtonInstance } from "@pod/features/(front)/preview-button";
import { IArtwork, IArtworkLayer, IArtworkTemplate } from "@pod/types/artwork";
import { ICampaign, ICampaignProduct, ICampaignProductImage } from "@pod/types/campaign";
import { NullableRef } from "@pod/types/common";
import { IFormGroup } from "@pod/types/preview";
import { ILanguagePack } from "@pod/types/translate";
import { FormInstance } from "antd";
import { Property } from "csstype";
import { createContext, PropsWithChildren, RefObject, useContext } from "react";

interface ContextDescriptor {
  previewOnly?: boolean;
  campaign: ICampaign | null;
  product: ICampaignProduct | null;
  artworks: IArtwork[];
  layersRef?: RefObject<Record<number, IArtworkLayer[]>>;
  formGroupsRef?: RefObject<Record<number, IFormGroup[]>>;
  filteredGroupsRef?: RefObject<Record<number, IFormGroup[]>>;
  templatesRef?: RefObject<Record<number, IArtworkTemplate | null>>;
  customizeFees: Record<number, number>;
  additionalProductFees: Record<number, number>;
  filteredArtworks: IArtwork[];
  filteredArtworksRef?: RefObject<IArtwork[]>;
  langData?: ILanguagePack;
  form: FormInstance;
  direction: Property.Direction;
  images: ICampaignProductImage[];
  currentImage: ICampaignProductImage | null;
  hasSkuTemplateConnection: boolean;
  skuId: number | null;
  unavailable: boolean;
  showPreviewBtn: boolean;
  createPreviewJson: () => Promise<CustomizationInformation | null>;
  restoreImageIfNeed: () => void;
  previewButtonRef: NullableRef<PreviewButtonInstance>;
  openByDrawer: boolean;
  currentImageId: number | null;
  setCurrentImageId: (value: number | null) => void;
  showPreviewWindow: boolean;
  artwork: IArtwork | null;
}

const Context = createContext<ContextDescriptor | null>(null);

export const useFrontContext = () => {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useFrontContext must be used within a children of <FrontContext>");
  }

  return context;
};

export const useFrontContext1 = () => {
  return useContext(Context);
};

export const FrontContext = ({ children, ...props }: PropsWithChildren & ContextDescriptor) => {
  const contextValue: ContextDescriptor = props;

  return <Context value={contextValue}>{children}</Context>;
};
