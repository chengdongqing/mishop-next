"use client";

import { createContext, useContext, useState, useCallback, type ReactNode } from "react";
import type { IBasicArtwork } from "@pod/types/artwork";

const ArtworkListContext = createContext<{
  saved: ReadonlyMap<number, IBasicArtwork>;
  recordSaved: (artwork: IBasicArtwork) => void;
  clearSaved: () => void;
} | null>(null);

export function ArtworkListRetention({ children }: { children: ReactNode }) {
  const [saved, setSaved] = useState<ReadonlyMap<number, IBasicArtwork>>(() => new Map());
  const recordSaved = useCallback((artwork: IBasicArtwork) => {
    setSaved((previous) => new Map(previous).set(artwork.id, artwork));
  }, []);
  const clearSaved = useCallback(() => {
    setSaved((previous) => (previous.size ? new Map() : previous));
  }, []);
  return (
    <ArtworkListContext.Provider value={{ saved, recordSaved, clearSaved }}>
      {children}
    </ArtworkListContext.Provider>
  );
}

export const useArtworkListRetention = () => useContext(ArtworkListContext);
