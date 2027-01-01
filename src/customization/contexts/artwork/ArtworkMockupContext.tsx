import { IArtworkLayer } from "@pod/types/artwork";
import { createContext, PropsWithChildren, useContext, useMemo } from "react";

interface ArtworkMockupContext {
  // 所有图层数据
  layers: IArtworkLayer[];
  // 是否将外部资源（如远程图片、字体等）内嵌，方便转为图片
  builtin: boolean;
  materialLight?: import("@pod/utils/artwork/material").Lighting;
  // 要显示边框的图层id
  borderedLayerId?: number;
}

const ArtworkMockupContext = createContext<ArtworkMockupContext | null>(null);

export function useArtworkMockupContext() {
  const context = useContext(ArtworkMockupContext);
  if (!context) {
    throw new Error(
      "useArtworkMockupContext must be used within a children of <ArtworkMockupContext>",
    );
  }

  return context;
}

export function ArtworkMockupProvider({
  children,
  ...restProps
}: ArtworkMockupContext & PropsWithChildren) {
  const contextValue = useMemo(() => {
    return restProps;
  }, Object.values(restProps));

  return <ArtworkMockupContext value={contextValue}>{children}</ArtworkMockupContext>;
}
