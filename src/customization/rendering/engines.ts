"use client";
import { useArtworkEngine, type ArtworkEngine } from "@/contexts/artwork-engine";
import {
  defineEngineAdapters,
  resolveEngineAdapter,
  type EngineAdapters,
  type RendererPlugin,
} from "./engine-contract";
import { svgEngine } from "./svg-engine";
import { canvasEngine } from "./canvas-engine";
export const rendererPlugins = defineEngineAdapters<RendererPlugin>({
  svg: svgEngine,
  canvas: canvasEngine,
});
export function getRenderer(id: ArtworkEngine) {
  return resolveEngineAdapter(rendererPlugins, id);
}
export function useRenderer() {
  return getRenderer(useArtworkEngine());
}
export function useEngineAdapter<T>(adapters: EngineAdapters<T>): T {
  return resolveEngineAdapter(adapters, useArtworkEngine());
}
