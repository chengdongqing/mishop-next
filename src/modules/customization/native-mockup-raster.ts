import { mockupSampleCrop } from "./mockup-sample";
/** Capture the actual authored/live design raster (not a screenshot).
 * RenderLattice owns all image-fit, local mask, opacity and perspective
 * compositing, including native CPU fallback when WebGPU is unavailable. */
import { isNativeMockupImageUrl, type NativeMockupComposition } from "./native-mockup";
import { nativeMockupCompositeLayer } from "./native-mockup-composite";
import { CompositePainter, imagePlacement, type CompositeLayer } from "render-lattice/canvas";
type Raster = (artworkId: number) => Promise<HTMLCanvasElement | OffscreenCanvas>;
const MAX_PIXELS = 40_000_000,
  MAX_EXPORT_PIXELS = 80_000_000;

export function mockupRasterFit(sw: number, sh: number, w: number, h: number, stretch = false) {
  return imagePlacement(
    { width: sw, height: sh },
    { width: w, height: h },
    stretch ? "stretch" : "contain",
  ).destination;
}

function checkedCanvas(width: number, height: number) {
  if (
    !Number.isSafeInteger(width) ||
    !Number.isSafeInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > 12000 ||
    height > 12000 ||
    width * height > MAX_PIXELS
  )
    throw Error("Mockup raster exceeds browser budget");
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}
async function loadImage(url: string, width: number, height: number) {
  if (!isNativeMockupImageUrl(url)) throw Error("Unapproved mockup raster URL");
  const image = new Image();
  image.src = url;
  await image.decode();
  if (image.naturalWidth !== width || image.naturalHeight !== height)
    throw Error("Mockup image dimensions changed");
  return image;
}

/** Interactive inspection can exceed a low-resolution mockup background. The
 * original bitmap cannot gain detail, but the editable design is rendered at
 * the higher sampling density instead of being downsampled before display. */
export function mockupRasterDimensions(
  width: number,
  height: number,
  maxSide?: number,
  minSide?: number,
) {
  const side = Math.max(width, height);
  const requested = minSide === undefined ? 1 : Math.max(1, minSide / side);
  const scale = maxSide === undefined ? requested : Math.min(requested, maxSide / side);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export async function renderNativeMockupImage(
  composition: NativeMockupComposition,
  raster: Raster,
  quality: number,
  maxSide?: number,
  minSide?: number,
  mime: "image/webp" | "image/png" = "image/webp",
): Promise<Blob> {
  if (typeof document === "undefined" || !Number.isFinite(quality) || quality < 0 || quality > 1)
    throw Error("Invalid mockup quality");
  const size = mockupRasterDimensions(composition.width, composition.height, maxSide, minSide);
  const out = checkedCanvas(size.width, size.height);
  const painter = new CompositePainter();
  try {
    const ctx = out.getContext("2d");
    if (!ctx) throw Error("Canvas unavailable");
    ctx.imageSmoothingQuality = "high";
    ctx.scale(out.width / composition.width, out.height / composition.height);
    const background = await loadImage(composition.imageUrl, composition.width, composition.height);
    const layers: CompositeLayer[] = [
      {
        x: 0,
        y: 0,
        width: composition.width,
        height: composition.height,
        source: background,
        fit: "stretch",
        overlay: composition.backgroundColor ? { fill: composition.backgroundColor } : undefined,
      },
    ];
    const artworks = new Map<number, HTMLCanvasElement | OffscreenCanvas>();
    const images = new Map<string, HTMLImageElement>();
    for (const layer of composition.layers) {
      if (!layer.opacity || layer.visible === false) continue;
      let source: CanvasImageSource;
      if (layer.type === "image") {
        const image =
          images.get(layer.imageUrl) ??
          (await loadImage(layer.imageUrl, layer.imageWidth, layer.imageHeight));
        if (image.naturalWidth !== layer.imageWidth || image.naturalHeight !== layer.imageHeight)
          throw Error("Overlay image dimensions changed");
        images.set(layer.imageUrl, image);
        source = image;
      } else {
        const artwork = artworks.get(layer.artworkId) ?? (await raster(layer.artworkId));
        artworks.set(layer.artworkId, artwork);
        source = artwork;
      }
      layers.push(nativeMockupCompositeLayer(layer, source));
    }
    if (layers.some((layer) => layer.perspective)) await painter.prepareGPU();
    painter.draw(ctx, layers, {
      maxDimension: 12000,
      maxPixels: MAX_PIXELS,
      maxTotalPixels: MAX_EXPORT_PIXELS,
    });
    return await new Promise<Blob>((resolve, reject) =>
      out.toBlob(
        (blob) => {
          if (!blob || blob.type !== mime)
            reject(Error("Device cannot encode requested mockup format"));
          else resolve(blob);
        },
        mime,
        quality,
      ),
    );
  } finally {
    painter.dispose();
    out.width = out.height = 0;
  }
}

/** Screen pixel density determines the required visible detail; use the actual
 * placed artwork's source resolution for a little extra sampling headroom.
 * Retain the original aspect ratio and existing native resolution. */
export function mockupPreviewScale(
  composition: NativeMockupComposition,
  displayWidth: number,
  deviceRatio: number,
  artworkSizes: ReadonlyMap<number, { width: number; height: number }>,
) {
  const screenScale = Math.max(1, (displayWidth * deviceRatio) / composition.width);
  let detailScale = 1;
  for (const layer of composition.layers) {
    if (layer.type === "image" || layer.visible === false || !layer.opacity) continue;
    const source = artworkSizes.get(layer.artworkId);
    if (!source || !(layer.width > 0 && layer.height > 0)) continue;
    const sampled = mockupSampleCrop(layer.sampleRegion, source) ?? source;
    const placement = mockupRasterFit(sampled.width, sampled.height, layer.width, layer.height);
    detailScale = Math.max(
      detailScale,
      Math.min(sampled.width / placement.width, sampled.height / placement.height),
    );
  }
  // Avoid allocating a huge raster for a tiny high-res logo which is barely
  // visible on-screen. The existing export budgets remain unchanged.
  const desired = Math.max(screenScale, Math.min(detailScale, screenScale * 1.25));
  const budget = Math.min(
    12000 / Math.max(composition.width, composition.height),
    Math.sqrt(MAX_PIXELS / (composition.width * composition.height)),
  );
  return Math.min(desired, budget);
}

/** Shared presentation dimensions for both storefront and admin preview dialogs. */
export const MOCKUP_PREVIEW_MODAL_WIDTH = 760;
export function mockupPreviewDisplayWidth(viewportWidth: number) {
  return Math.max(1, Math.min(MOCKUP_PREVIEW_MODAL_WIDTH, viewportWidth - 32) - 48);
}

/** Lossless, device-aware display only; the cart's compact persisted WebP is unchanged. */
export async function renderNativeMockupPreview(
  composition: NativeMockupComposition,
  raster: Raster,
  displayWidth: number,
  deviceRatio: number,
) {
  const canvases = new Map<number, HTMLCanvasElement | OffscreenCanvas>();
  const get = async (id: number) => {
    const cached = canvases.get(id);
    if (cached) return cached;
    const canvas = await raster(id);
    canvases.set(id, canvas);
    return canvas;
  };
  for (const layer of composition.layers) {
    if (layer.type !== "image" && layer.visible !== false && layer.opacity)
      await get(layer.artworkId);
  }
  const scale = mockupPreviewScale(composition, displayWidth, deviceRatio, canvases);
  const target = Math.max(composition.width, composition.height) * scale;
  return renderNativeMockupImage(composition, get, 1, undefined, target, "image/png");
}
