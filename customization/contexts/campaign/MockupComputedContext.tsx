"use no memo";
import { ICampaignLayer } from "@pod/types/campaign";
import { createContext, PropsWithChildren, useContext } from "react";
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
  "use no memo";
  const { layers, currentLayerId } = useMockupEditorContext().value;

  // The selected layer is an ahooks mutable proxy, whose identity stays stable
  // when its fields change. Publish a fresh context value on every upstream
  // mutation rather than letting the compiler cache that reference.
  const currentLayer = currentLayerId
    ? (layers.find((layer) => layer.id === currentLayerId) ?? null)
    : null;

  const contextValue: ContextDescriptor = {
    currentLayer,
  };

  return <Context value={contextValue}>{children}</Context>;
};
