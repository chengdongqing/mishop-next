"use client";
import { createContext, useContext } from "react";

export type ArtworkEngine = "svg" | "canvas";
export const ArtworkEngineContext = createContext<ArtworkEngine>("svg");
export function useArtworkEngine() {
  return useContext(ArtworkEngineContext);
}
export function useCanvasEngine() {
  return useArtworkEngine() === "canvas";
}

/** Temporary design-editor comparison. Outside an editor, WebGL stays the
 * preferred material renderer; no persisted site or artwork setting. */
export const ArtworkMaterial2DContext = createContext(false);
export function useArtworkMaterial2D() {
  return useContext(ArtworkMaterial2DContext);
}
