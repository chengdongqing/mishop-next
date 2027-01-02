import type { BaseLayer, ShapeLayer, SceneDocument, EditIntent } from "render-lattice/core";
import { applyEditIntent } from "render-lattice/core";
import type { IArtworkLayer } from "@pod/types/artwork";
import { material } from "@pod/utils/artwork/material";
import { toMaterial } from "./material";
import type { BoundingRect } from "@pod/types/common";

/** Layer IDs in save files remain numeric; neutral render IDs are strings and
 * additional private child nodes are scoped beneath them. */
export const neutralLayerId = (layer: IArtworkLayer) => String(layer.id);
function anchor(layer: IArtworkLayer) {
  const t = layer.tools;
  if (layer.type === "text")
    return { x: t.textAlign === "left" ? 0 : t.textAlign === "right" ? 1 : 0.5, y: 0.5 };
  return { x: t.originX === "center" ? 0.5 : 0, y: t.originY === "center" ? 0.5 : 0 };
}
/** Move from MiShop's historical stored anchor to the neutral top-left box.
 * Legacy preview rectangles are already normalized for non-text layers. */
export function toMishopLayerBox(
  layer: IArtworkLayer,
  rect?: BoundingRect | null,
  editor = false,
  zoom = 1,
): BaseLayer | undefined {
  const t = layer.tools,
    width = (rect?.width ?? t.width) * zoom,
    height = (rect?.height ?? t.height) * zoom;
  const left = (rect?.left ?? t.left) * zoom,
    top = (rect?.top ?? t.top) * zoom,
    rotation = rect?.angle ?? t.angle;
  if (![width, height, left, top, rotation].every(Number.isFinite) || width <= 0 || height <= 0)
    return;
  const a = editor || layer.type === "text" ? anchor(layer) : { x: 0, y: 0 };
  return {
    id: neutralLayerId(layer),
    name: layer.title,
    x: left - width * a.x,
    y: top - height * a.y,
    width,
    height,
    rotation,
    visible: layer.visible,
    locked: !layer.selectable,
  };
}
/** The same authored rectangle is used by live Canvas and scene capture. */
export function toMishopColorLayer(
  layer: IArtworkLayer,
  editor = false,
  cachedRect?: BoundingRect | null,
  zoom = 1,
  register?: (url: string) => string,
): ShapeLayer | undefined {
  const geometry = toMishopLayerBox(layer, cachedRect, editor, zoom);
  return geometry
    ? {
        ...geometry,
        type: "shape",
        shape:
          layer.tools.shapeKind &&
          ["rect", "circle", "ellipse", "triangle", "star", "heart", "polygon"].includes(
            layer.tools.shapeKind,
          )
            ? layer.tools.shapeKind
            : "rect",
        fill: layer.tools.fill || "transparent",
        material: toMaterial(material(layer.tools.material), register),
      }
    : undefined;
}
/** Apply a library geometry edit back to MiShop's persisted anchor fields. The
 * host still owns selection, history, snapping, text-size fitting and saving. */
export function applyMishopGeometryIntent(
  layer: IArtworkLayer,
  intent: EditIntent,
): Partial<BoundingRect> | undefined {
  const box = toMishopLayerBox(layer, null, true);
  if (
    !box ||
    !("id" in intent) ||
    intent.id !== box.id ||
    !["move", "resize", "rotate"].includes(intent.type)
  )
    return;
  const geometry: ShapeLayer = { ...box, type: "shape", shape: "rect" };
  const scene: SceneDocument = {
    width: Math.max(1, box.width),
    height: Math.max(1, box.height),
    layers: [geometry],
  };
  const updated = applyEditIntent(scene, intent).layers[0];
  if (
    !updated ||
    ![updated.x, updated.y, updated.width, updated.height, updated.rotation ?? 0].every(
      Number.isFinite,
    ) ||
    updated.width <= 0 ||
    updated.height <= 0
  )
    return;
  const a = anchor(layer);
  return {
    left: updated.x + a.x * updated.width,
    top: updated.y + a.y * updated.height,
    width: updated.width,
    height: updated.height,
    angle: updated.rotation ?? 0,
  };
}
/** Native editor drags report a historical anchor point; the library edit
 * intent is top-left, so no drawing/font/business fields are rewritten. */
export function moveMishopLayer(layer: IArtworkLayer, left: number, top: number) {
  const a = anchor(layer),
    t = layer.tools;
  return applyMishopGeometryIntent(layer, {
    type: "move",
    id: neutralLayerId(layer),
    x: left - a.x * t.width,
    y: top - a.y * t.height,
  });
}
