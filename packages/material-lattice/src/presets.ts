import { defaultMaterial, type MaterialParameters } from "./model.js";
function preset(
  key: string,
  base: Partial<Omit<MaterialParameters, "surface">>,
  surface: Partial<MaterialParameters["surface"]>,
) {
  const initial = defaultMaterial();
  return { key, parameters: { ...initial, ...base, surface: { ...initial.surface, ...surface } } };
}
/** Presets are data, never a mandatory shader switch. Every value remains editable. */
export const materialPresets = [
  preset(
    "stone",
    { color: "#85817b", roughness: 94, depth: 28, texture: 75 },
    { pattern: "stone", occlusion: 58, heightStrength: 80, specular: 14 },
  ),
  preset(
    "wood",
    { color: "#81512d", roughness: 67, texture: 70, depth: 12 },
    { pattern: "wood", textureScale: 95, heightStrength: 45, specular: 24 },
  ),
  preset(
    "leather",
    { color: "#633a25", roughness: 72, depth: 15, texture: 65 },
    { pattern: "leather", heightStrength: 56, occlusion: 42, specular: 22 },
  ),
  preset(
    "paper",
    { color: "#f1e7d2", roughness: 98, texture: 34 },
    { pattern: "paper", specular: 8, heightStrength: 12 },
  ),
  preset(
    "cloth",
    { color: "#486c92", roughness: 92, texture: 76 },
    { pattern: "fabric", heightStrength: 45, specular: 10, subsurface: 20 },
  ),
  preset(
    "glass",
    { color: "#b5e1f1", roughness: 7, depth: 5 },
    { ior: 1.52, transmission: 85, opacity: 100, specular: 90, clearcoat: 30 },
  ),
  preset(
    "metal",
    { color: "#aab8c8", metallic: 100, roughness: 27, texture: 38 },
    { anisotropy: 70, specular: 100, clearcoat: 12 },
  ),
  preset(
    "ceramic",
    { color: "#f4eee8", roughness: 25, depth: 3 },
    { specular: 60, clearcoat: 75, subsurface: 12 },
  ),
  preset(
    "glow",
    { color: "#27c1ff", roughness: 30, iridescence: 25 },
    { emission: 90, emissionColor: "#27c1ff", clearcoat: 70 },
  ),
] as const;
