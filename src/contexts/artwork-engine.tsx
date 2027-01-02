"use client";
import { createContext, useContext } from "react";

export type ArtworkEngine = "svg" | "canvas";
export const ArtworkEngineContext = createContext<ArtworkEngine>("canvas");
export const ARTWORK_ENGINE_EVENT = "mishop:artwork-engine";
export const ARTWORK_ENGINE_STORAGE = "mishop:artwork-engine-updated";
export function announceArtworkEngine(engine: ArtworkEngine) {
  window.dispatchEvent(new CustomEvent(ARTWORK_ENGINE_EVENT, { detail: engine }));
  try {
    localStorage.setItem(ARTWORK_ENGINE_STORAGE, String(Date.now()));
  } catch {
    /* storage disabled */
  }
}
export function useArtworkEngine() {
  return useContext(ArtworkEngineContext);
}
export function useCanvasEngine() {
  return useArtworkEngine() === "canvas";
}

/** Temporary design-editor comparison. Outside an editor, WebGPU stays the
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
