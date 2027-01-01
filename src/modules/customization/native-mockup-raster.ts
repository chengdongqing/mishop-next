/** Capture the actual authored/live design raster (not a screenshot).
 * RenderLattice owns all image-fit, local mask, opacity and perspective
 * compositing, including native CPU fallback when WebGL is unavailable. */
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

export async function renderNativeMockupImage(
  composition: NativeMockupComposition,
  raster: Raster,
  quality: number,
  maxSide?: number,
): Promise<Blob> {
  if (typeof document === "undefined" || !Number.isFinite(quality) || quality < 0 || quality > 1)
    throw Error("Invalid mockup quality");
  const scale =
    maxSide === undefined
      ? 1
      : Math.min(1, maxSide / Math.max(composition.width, composition.height));
  const out = checkedCanvas(
    Math.max(1, Math.round(composition.width * scale)),
    Math.max(1, Math.round(composition.height * scale)),
  );
  const painter = new CompositePainter();
  try {
    const ctx = out.getContext("2d");
    if (!ctx) throw Error("Canvas unavailable");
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
    painter.draw(ctx, layers, {
      maxDimension: 12000,
      maxPixels: MAX_PIXELS,
      maxTotalPixels: MAX_EXPORT_PIXELS,
    });
    return await new Promise<Blob>((resolve, reject) =>
      out.toBlob(
        (blob) => {
          if (!blob || blob.type !== "image/webp")
            reject(Error("Device cannot encode requested WebP mockup"));
          else resolve(blob);
        },
        "image/webp",
        quality,
      ),
    );
  } finally {
    painter.dispose();
    out.width = out.height = 0;
  }
}
