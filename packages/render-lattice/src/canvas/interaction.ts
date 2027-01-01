import type { SceneDocument } from "../core/scene.js";
import { getSelectionControls } from "../editor/geometry.js";
import { drawRectControl, type RectControlOptions } from "../editor/legacy-compatible-controls.js";
export interface CanvasControlStyle extends RectControlOptions {
  zoom?: number;
}
/** Overlay chrome is shared with the lower-level native control painter. */
export function drawCanvasControls(
  ctx: CanvasRenderingContext2D,
  scene: SceneDocument,
  selectedIds: readonly string[],
  options: CanvasControlStyle = {},
): void {
  const zoom = options.zoom ?? 1;
  drawRectControl(ctx, getSelectionControls(scene, selectedIds, zoom), zoom, options);
}
