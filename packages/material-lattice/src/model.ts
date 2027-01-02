/** Values are portable across text/shape masks and real 3D meshes. Percentages
 * are authored as 0–100; index of refraction is dimensionless (1–3). */
export const textureSlots = [
  "baseColor",
  "normal",
  "height",
  "roughness",
  "metallic",
  "occlusion",
  "emission",
  "opacity",
] as const;
export type TextureSlot = (typeof textureSlots)[number];
export type TextureSlots = Partial<Record<TextureSlot, string>>;
export const texturePatterns = ["none", "stone", "wood", "paper", "leather", "fabric"] as const;
export type TexturePattern = (typeof texturePatterns)[number];
export interface PbrSurface {
  specular: number;
  ior: number;
  opacity: number;
  transmission: number;
  occlusion: number;
  emission: number;
  emissionColor: string;
  clearcoat: number;
  subsurface: number;
  anisotropy: number;
  normalStrength: number;
  heightStrength: number;
  textureScale: number;
  textureAngle: number;
  pattern: TexturePattern;
  maps: TextureSlots;
}
export interface MaterialParameters {
  color: string;
  metallic: number;
  roughness: number;
  depth: number;
  texture: number;
  iridescence: number;
  surface: PbrSurface;
}
export const defaultSurface = (): PbrSurface => ({
  specular: 45,
  ior: 1.5,
  opacity: 100,
  transmission: 0,
  occlusion: 0,
  emission: 0,
  emissionColor: "#ffffff",
  clearcoat: 0,
  subsurface: 0,
  anisotropy: 0,
  normalStrength: 50,
  heightStrength: 30,
  textureScale: 100,
  textureAngle: 0,
  pattern: "none",
  maps: {},
});
export const defaultMaterial = (): MaterialParameters => ({
  color: "#808080",
  metallic: 0,
  roughness: 50,
  depth: 0,
  texture: 0,
  iridescence: 0,
  surface: defaultSurface(),
});
export const surfaceRanges = {
  specular: [0, 100],
  ior: [1, 3],
  opacity: [0, 100],
  transmission: [0, 100],
  occlusion: [0, 100],
  emission: [0, 100],
  clearcoat: [0, 100],
  subsurface: [0, 100],
  anisotropy: [0, 100],
  normalStrength: [0, 100],
  heightStrength: [0, 100],
  textureScale: [10, 800],
  textureAngle: [0, 360],
} as const;
export type SurfaceRangeKey = keyof typeof surfaceRanges;
export function normalizeSurface(input?: Partial<PbrSurface>): PbrSurface {
  const result = defaultSurface();
  for (const key of Object.keys(surfaceRanges) as SurfaceRangeKey[]) {
    const value = input?.[key],
      [min, max] = surfaceRanges[key];
    if (typeof value === "number" && Number.isFinite(value))
      result[key] = Math.max(min, Math.min(max, value));
  }
  if (typeof input?.emissionColor === "string" && /^#[a-f\d]{6}$/i.test(input.emissionColor))
    result.emissionColor = input.emissionColor;
  if (input?.pattern && texturePatterns.includes(input.pattern)) result.pattern = input.pattern;
  for (const slot of textureSlots) {
    const asset = input?.maps?.[slot];
    if (
      typeof asset === "string" &&
      asset.length &&
      (asset.length <= 512 ||
        (/^data:image\/(?:png|jpeg|webp);base64,/.test(asset) && asset.length <= 12 * 1024 * 1024))
    )
      result.maps[slot] = asset;
  }
  return result;
}
/** Assets are opaque references. The host provides resolution and storage;
 * nothing in the material package knows a database or URL naming scheme. */
export function mapSurfaceAssets(surface: PbrSurface, resolve: (id: string) => string): PbrSurface {
  return {
    ...surface,
    maps: Object.fromEntries(
      textureSlots.flatMap((slot) =>
        surface.maps[slot] ? [[slot, resolve(surface.maps[slot]!)]] : [],
      ),
    ),
  };
}
