import type { MaterialTextureAtlas } from "material-lattice";
import type { Lighting, Material } from "../core/scene.js";
import type { Point } from "../core/types.js";
import { MaterialRenderer, type MaterialMask, type MaterialInkBounds } from "../webgpu/material.js";
import { resolveLighting, resolveMaterial } from "../webgpu/material-parameters.js";

export interface MaterialScene {
  effect: Material;
  light?: Lighting;
  size: number;
  force2D?: boolean;
  renderer?: MaterialRenderer;
  atlas?: MaterialTextureAtlas;
}
const resources = new WeakMap<Document, MaterialRenderer>();

function sharedMaterialRenderer(owner: Document): MaterialRenderer {
  let renderer = resources.get(owner);
  if (!renderer) {
    renderer = new MaterialRenderer(owner);
    resources.set(owner, renderer);
  }
  return renderer;
}
function solidColor(owner: Document, value: string): string {
  if (/^#[0-9a-f]{6}$/i.test(value)) return value;
  if (/^#[0-9a-f]{3}$/i.test(value))
    return (
      "#" +
      value
        .slice(1)
        .split("")
        .map((c) => c + c)
        .join("")
    );
  const probe = owner.createElement("canvas");
  probe.width = probe.height = 1;
  const ctx = probe.getContext("2d", { willReadFrequently: true });
  if (!ctx) return "#000000";
  ctx.fillStyle = "#000000";
  ctx.fillStyle = value;
  ctx.fillRect(0, 0, 1, 1);
  const rgb = ctx.getImageData(0, 0, 1, 1).data;
  probe.width = probe.height = 0;
  return "#" + Array.from(rgb.subarray(0, 3), (v) => v.toString(16).padStart(2, "0")).join("");
}
/** The mask paints white glyph fill and black stroke; alpha is coverage.
 * RenderLattice applies this to native Canvas text, not serialized SVG.
 * Supply a renderer-owned resource to reuse textures across layers. */
export function createMaterialPainter(
  mask: MaterialMask,
  scene: MaterialScene,
  stroke = "#000000",
  origin: Point = { x: 0, y: 0 },
  inkBounds?: MaterialInkBounds,
): MaterialMask {
  const effect = resolveMaterial(scene.effect);
  const resolved = {
    effect,
    light: resolveLighting(effect.lighting ?? scene.light),
    size: scene.size,
    force2D: scene.force2D,
    atlas: scene.atlas,
  };
  let parsed: string | undefined;
  return (ctx) => {
    const owner = ctx.canvas.ownerDocument;
    parsed ??= solidColor(owner, stroke);
    (scene.renderer ?? sharedMaterialRenderer(owner)).draw(
      ctx,
      mask,
      resolved,
      parsed,
      origin,
      inkBounds,
    );
  };
}

/** Releases the default document-local resource if no explicit renderer was supplied. */
export function disposeMaterialResources(owner: Document = document): void {
  resources.get(owner)?.dispose();
  resources.delete(owner);
}
