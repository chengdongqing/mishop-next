"use client";
import { createContext, useContext } from "react";

export type ArtworkEngine = "svg" | "canvas";
export const ArtworkEngineContext = createContext<ArtworkEngine>("canvas");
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

/** Canvas content renderer is independent of the selected control surface. */
export type EditorControlMode = "html" | "canvas-overlay" | "canvas-inline";
export const EditorControlModeContext = createContext<EditorControlMode>("canvas-overlay");
export function useEditorControlMode() {
  return useContext(EditorControlModeContext);
}
