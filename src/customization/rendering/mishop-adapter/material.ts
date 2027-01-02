import { mapSurfaceAssets } from "material-lattice";
import { lighting, type Material } from "@pod/utils/artwork/material";
import type { Material as SceneMaterial } from "render-lattice/core";
export function toMaterial(
  value: Material | undefined,
  register?: (url: string) => string,
): SceneMaterial | undefined {
  if (!value) return;
  return {
    type: value.finish === "laser" ? "engrave" : value.finish,
    color: value.color,
    intensity: value.intensity,
    depth: value.depth,
    texture: value.texture,
    roughness: value.roughness,
    ...(value.finish === "custom"
      ? {
          metallic: value.metallic,
          iridescence: value.iridescence,
          surface:
            value.surface && (register ? mapSurfaceAssets(value.surface, register) : value.surface),
        }
      : {}),
    ...(value.lighting
      ? {
          lighting: {
            angle: lighting(value.lighting).angle,
            elevation: lighting(value.lighting).elevation,
            intensity: lighting(value.lighting).power,
          },
        }
      : {}),
  };
}
