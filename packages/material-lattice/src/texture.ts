import { textureSlots, type PbrSurface, type TextureSlot } from "./model.js";
/** A small shared atlas for decoded material textures. The consumer provides
 * image decoding. No network, database, or scene dependencies live here. */
export interface MaterialTextureAtlas {
  canvas: HTMLCanvasElement;
  pixels: Uint8ClampedArray;
  tile: number;
}
const defaults: Record<TextureSlot, string> = {
  baseColor: "#ffffff",
  normal: "#8080ff",
  height: "#808080",
  roughness: "#ffffff",
  metallic: "#ffffff",
  occlusion: "#ffffff",
  emission: "#ffffff",
  opacity: "#ffffff",
};
const identities = new WeakMap<object, number>();
let nextIdentity = 1;
const documentCaches = new WeakMap<Document, Map<string, MaterialTextureAtlas>>();
function identity(image: CanvasImageSource) {
  let id = identities.get(image);
  if (!id) {
    id = nextIdentity++;
    identities.set(image, id);
  }
  return id;
}
/** Decode once and reuse immutable image atlases across repeated layer paints.
 * Keep a bounded document-local cache, and retain higher resolution for
 * large authored textures while avoiding large allocations for thumbnails. */
export async function prepareTextureAtlas(
  surface: PbrSurface | undefined,
  load: (id: string) => Promise<CanvasImageSource>,
  owner: Document = document,
  preferredSize = 512,
): Promise<MaterialTextureAtlas> {
  const images = await Promise.all(
    textureSlots.map((slot) => (surface?.maps[slot] ? load(surface.maps[slot]!) : undefined)),
  );
  const dimension = (image: CanvasImageSource | undefined) => {
    if (!image) return 0;
    const raster = image as {
      naturalWidth?: number;
      naturalHeight?: number;
      width?: number;
      height?: number;
      videoWidth?: number;
      videoHeight?: number;
    };
    return Math.max(
      (raster.naturalWidth ?? raster.videoWidth ?? Number(raster.width)) || 0,
      (raster.naturalHeight ?? raster.videoHeight ?? Number(raster.height)) || 0,
    );
  };
  const largest = Math.max(...images.map(dimension));
  const tile = largest
    ? Math.max(64, Math.min(1024, Math.round(preferredSize), 2 ** Math.ceil(Math.log2(largest))))
    : 1;
  let cache = documentCaches.get(owner);
  if (!cache) {
    cache = new Map();
    documentCaches.set(owner, cache);
  }
  const key = JSON.stringify([tile, ...images.map((image) => (image ? identity(image) : null))]);
  const cached = cache.get(key);
  if (cached) {
    cache.delete(key);
    cache.set(key, cached);
    return cached;
  }
  const canvas = owner.createElement("canvas");
  canvas.width = tile * 4;
  canvas.height = tile * 2;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw Error("Material texture atlas unavailable");
  for (let i = 0; i < textureSlots.length; i++) {
    const slot = textureSlots[i],
      x = (i % 4) * tile,
      y = Math.floor(i / 4) * tile;
    ctx.fillStyle = defaults[slot];
    ctx.fillRect(x, y, tile, tile);
    const image = images[i];
    if (image) ctx.drawImage(image, x, y, tile, tile);
  }
  const atlas = { canvas, pixels: ctx.getImageData(0, 0, canvas.width, canvas.height).data, tile };
  cache.set(key, atlas);
  let pixels = [...cache.values()].reduce(
    (sum, entry) => sum + entry.canvas.width * entry.canvas.height,
    0,
  );
  while (cache.size > 1 && (cache.size > 24 || pixels > 8_388_608)) {
    const first = cache.keys().next().value!;
    const old = cache.get(first)!;
    pixels -= old.canvas.width * old.canvas.height;
    cache.delete(first);
  }
  return atlas;
}
export function sampleTexture(
  atlas: MaterialTextureAtlas,
  slot: TextureSlot,
  u: number,
  v: number,
): [number, number, number] {
  const i = textureSlots.indexOf(slot),
    t = atlas.tile;
  const x = (i % 4) * t + Math.round((u - Math.floor(u)) * (t - 1)),
    y = Math.floor(i / 4) * t + Math.round((v - Math.floor(v)) * (t - 1));
  const pos = (y * atlas.canvas.width + x) * 4;
  return [atlas.pixels[pos] / 255, atlas.pixels[pos + 1] / 255, atlas.pixels[pos + 2] / 255];
}
export function textureUV(x: number, y: number, surface: PbrSurface): [number, number] {
  const a = (surface.textureAngle * Math.PI) / 180,
    s = surface.textureScale / 100;
  return [(x * Math.cos(a) + y * Math.sin(a)) * s, (-x * Math.sin(a) + y * Math.cos(a)) * s];
}
