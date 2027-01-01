import type { ComponentType, CSSProperties, ReactNode } from "react";
import type { ArtworkEngine } from "@/contexts/artwork-engine";

/** Each backend implements surface, reference and interaction layout contracts.
 * No business state, scene data, or persistence is owned by an engine. */
export interface ArtworkSurfaceProps {
  width: number;
  height: number;
  id?: string;
  sourceId?: string;
  displayWidth?: number;
  displayHeight?: number;
  className?: string;
  interactive?: boolean;
  controls?: ReactNode;
  children: ReactNode;
}
export interface ArtworkReferenceProps {
  id: string;
  children: ReactNode;
  style?: CSSProperties;
  label?: string;
}
export interface RendererPlugin {
  id: ArtworkEngine;
  label: string;
  Surface: ComponentType<ArtworkSurfaceProps>;
  Reference: ComponentType<ArtworkReferenceProps>;
  /** Interaction overlay placement and shared-frame policy, not engine names. */
  controls: "surface" | "overlay";
  sharedFrame: "raster" | "vector";
}
/** A feature can register its own strongly typed adapter without importing
 * admin-only components into the public product renderer. Every built-in
 * must implement the feature contract; an absent adapter is a programming error. */
export class RendererRegistry<Id extends string, T> {
  private readonly adapters = new Map<Id, T>();
  register(id: Id, adapter: T) {
    if (this.adapters.has(id)) throw Error(`Renderer adapter already registered: ${id}`);
    this.adapters.set(id, adapter);
  }
  resolve(id: Id): T {
    if (!this.adapters.has(id)) throw Error(`Renderer adapter unavailable: ${id}`);
    return this.adapters.get(id)!;
  }
  values(): readonly T[] {
    return Array.from(this.adapters.values());
  }
}
export type EngineAdapters<T> = RendererRegistry<ArtworkEngine, T>;
export function defineEngineAdapters<T>(
  adapters: Readonly<Record<ArtworkEngine, T>>,
): EngineAdapters<T> {
  const registry = new RendererRegistry<ArtworkEngine, T>();
  for (const id of Object.keys(adapters) as ArtworkEngine[]) registry.register(id, adapters[id]);
  return registry;
}
export function resolveEngineAdapter<T>(adapters: EngineAdapters<T>, id: ArtworkEngine): T {
  return adapters.resolve(id);
}
