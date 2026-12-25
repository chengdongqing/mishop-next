import { Size } from "@pod/types/common";
import { createContext, PropsWithChildren, useContext } from "react";

interface ContextDescriptor {
  productImageSize?: Size;
  containerSize?: Size;
}

const Context = createContext<ContextDescriptor | null>(null);

export const useMockupCanvasContext = () => {
  const context = useContext(Context);
  if (!context) {
    throw new Error(
      "useMockupCanvasContext must be used within a children of <MockupCanvasContext>",
    );
  }

  return context;
};

type MockupCanvasContextProps = ContextDescriptor & PropsWithChildren;

export const MockupCanvasContext = ({ children, ...props }: MockupCanvasContextProps) => {
  return <Context value={props}>{children}</Context>;
};
