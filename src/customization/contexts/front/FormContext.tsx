import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { ICampaignProductImage } from "@pod/types/campaign";
import { IFormGroup } from "@pod/types/preview";
import { ILanguagePack } from "@pod/types/translate";
import { EventEmitter } from "ahooks/lib/useEventEmitter";
import type { CSSProperties } from "react";
import { createContext, PropsWithChildren, useContext, useMemo } from "react";

interface ContextDescriptor {
  artwork: IArtwork;
  adminArtworkPreview?: boolean;
  templateId?: number;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  direction?: NonNullable<CSSProperties["direction"]>;
  langData?: ILanguagePack;
  productImages?: ICampaignProductImage[];
  productId?: number | null;
  emitter: EventEmitter<LayerEmitValues>;
}

export interface LayerEmitValues {
  layerId: number;
  formKey: string;
  value: unknown;
}

export const Context = createContext<ContextDescriptor | null>(null);

export const useFormContext = () => {
  const context = useContext(Context);
  if (!context) {
    throw new Error("useFormContext must be used within a children of <FormContext>");
  }

  return context;
};

export const FormContext = ({ children, ...restProps }: ContextDescriptor & PropsWithChildren) => {
  const contextValue = useMemo(() => restProps, Object.values(restProps));

  return <Context value={contextValue}>{children}</Context>;
};
