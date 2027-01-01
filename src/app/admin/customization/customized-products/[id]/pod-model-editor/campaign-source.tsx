"use no memo";
import { createContext, useContext, type PropsWithChildren } from "react";
import type { Size } from "@pod/types/common";
export type EditorArtwork = {
  id: number;
  name: string;
  width: number;
  high: number;
  preview_image: string;
};
type Source = { artworks: EditorArtwork[]; image: { image_url: string }; imageSize: Size };
const Context = createContext<Source | null>(null);
export function NativeModelSource({ children, value }: PropsWithChildren<{ value: Source }>) {
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useCampaignComputedContext() {
  const value = useContext(Context);
  if (!value) throw Error("Missing native model source");
  return value;
}

/** Local model source lives under the model editor's temporary engine. */
export function modelArtworkSourceId(id: number) {
  return `artwork_${id}_model`;
}
