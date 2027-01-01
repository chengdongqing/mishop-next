import { MishopCanvasSession } from "@pod/rendering/mishop-adapter/canvas-session";
import type { LayerPaint } from "./paint";
import type { AlignmentGuide } from "@pod/components/EditorWorkspace/smart-guide-geometry";

/** Engine-neutral, immutable drawing input. No element, XML or SVG geometry. */
export interface SceneLayer {
  id: number;
  prepare(signal: AbortSignal): Promise<LayerPaint> | LayerPaint;
  composited?: boolean;
  /** Editor pose changes can retain the exact same prepared content command.
   * Offset is in authored scene pixels and is applied only by the compositor. */
  paintKey?: object;
  offset?: { x: number; y: number };
  active?: boolean;
}
export class NativeScene {
  width = 0;
  height = 0;
  grid = false;
  guides: readonly AlignmentGuide[] = [];
  private engine?: MishopCanvasSession;
  renderSession() {
    return (this.engine ??= new MishopCanvasSession());
  }
  disposeEngine() {
    this.engine?.dispose();
    this.engine = undefined;
  }
  private layers = new Map<number, SceneLayer>();
  private order: readonly number[] = [];
  onChange = () => {};
  setSize(width: number, height: number) {
    if (width === this.width && height === this.height) return;
    this.width = width;
    this.height = height;
    this.onChange();
  }
  setOrder(order: readonly number[]) {
    if (order.length === this.order.length && order.every((id, i) => id === this.order[i])) return;
    this.order = order;
    this.onChange();
  }
  setGuides(grid: boolean, guides: readonly AlignmentGuide[]) {
    if (grid === this.grid && guides === this.guides) return;
    this.grid = grid;
    this.guides = guides;
    this.onChange();
  }
  setLayer(layer: SceneLayer) {
    this.layers.set(layer.id, layer);
    this.onChange();
    return () => {
      if (this.layers.get(layer.id) === layer) {
        this.layers.delete(layer.id);
        this.onChange();
      }
    };
  }
  snapshot(): SceneLayer[] {
    return this.order.flatMap((id) => {
      const layer = this.layers.get(id);
      return layer ? [layer] : [];
    });
  }
}
