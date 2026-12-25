import { ICampaignLayer } from "@pod/types/campaign";
import { createContext, PropsWithChildren, useContext, useMemo } from "react";
import { useMockupEditorContext } from "./MockupEditorContext";

interface ContextDescriptor {
  currentLayer: ICampaignLayer | null;
}

const Context = createContext<ContextDescriptor | null>(null);

export const useMockupComputedContext = () => {
  const context = useContext(Context);
  if (!context) {
    throw new Error(
      "useMockupComputedContext must be used within a children of <MockupComputedContext>",
    );
  }

  return context;
};

export const MockupComputedContext = ({ children }: PropsWithChildren) => {
  const { layers, currentLayerId } = useMockupEditorContext().value;

  const currentLayer = useMemo(() => {
    if (!currentLayerId) return null;

    return (
      layers.find((layer) => {
        return layer.id === currentLayerId;
      }) || null
    );
  }, [layers, currentLayerId]);

  const contextValue: ContextDescriptor = {
    currentLayer,
  };

  return <Context value={contextValue}>{children}</Context>;
};
