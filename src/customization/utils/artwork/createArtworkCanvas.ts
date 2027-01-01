import { defineEngineAdapters, resolveEngineAdapter } from "@pod/rendering/engine-contract";
import type { ArtworkEngine } from "@/contexts/artwork-engine";
import { getArtworkRasterSize } from "@pod/utils/artwork/artworkRasterSize";
import { is_iOS } from "@pod/utils/common";
import { canvasToBlob, createCanvas } from "@pod/utils/file";
import type { ArtworkRasterProps } from "./createNativeArtworkCanvas";

export interface ArtworkCaptureProps extends ArtworkRasterProps {
  /** Explicit capture mode. Canvas is the default; callers may request SVG explicitly. */
  engine?: ArtworkEngine;
}

type RasterCanvas = HTMLCanvasElement | OffscreenCanvas;
interface RasterAdapter {
  canvas(props: ArtworkRasterProps): Promise<RasterCanvas>;
  image(props: ArtworkRasterProps): Promise<HTMLImageElement>;
  source(props: ArtworkRasterProps): Promise<RasterCanvas | HTMLImageElement>;
}
async function svgImage(props: ArtworkRasterProps) {
  const { default: createArtworkSvg } = await import("./createArtworkSvg");
  return decodeBlob(new Blob([await createArtworkSvg(props)], { type: "image/svg+xml" }));
}
async function canvasRaster(props: ArtworkRasterProps) {
  const { createNativeArtworkCanvas } = await import("./createNativeArtworkCanvas");
  return createNativeArtworkCanvas(props);
}
function imageRaster(image: HTMLImageElement, props: ArtworkRasterProps): RasterCanvas {
  const { width, height } = getArtworkRasterSize(
    props.artwork.width,
    props.artwork.high,
    props.rasterScale ?? 1,
  );
  const canvas = createCanvas(width, height);
  canvas.getContext("2d")!.drawImage(image, 0, 0, width, height);
  return canvas;
}
const rasterAdapters = defineEngineAdapters<RasterAdapter>({
  svg: {
    canvas: async (props) => imageRaster(await svgImage(props), props),
    image: svgImage,
    source: svgImage,
  },
  canvas: {
    canvas: canvasRaster,
    source: canvasRaster,
    image: async (props) => {
      const canvas = await canvasRaster(props);
      try {
        return await decodeBlob(await canvasToBlob(canvas, "image/png"));
      } finally {
        canvas.width = canvas.height = 0;
      }
    },
  },
});
/** Rasterize the selected backend at authored resolution, not screen size. */
export default async function createArtworkCanvas(
  { engine = "canvas", ...props }: ArtworkCaptureProps,
  sourceImage?: HTMLImageElement,
) {
  return sourceImage
    ? imageRaster(sourceImage, props)
    : resolveEngineAdapter(rasterAdapters, engine).canvas(props);
}
export async function createArtworkImage({ engine = "canvas", ...props }: ArtworkCaptureProps) {
  return resolveEngineAdapter(rasterAdapters, engine).image(props);
}
/** Native composition may use its canvas directly, without PNG encode/decode. */
export async function createArtworkPaintSource({
  engine = "canvas",
  ...props
}: ArtworkCaptureProps) {
  return resolveEngineAdapter(rasterAdapters, engine).source(props);
}

async function decodeBlob(blob: Blob) {
  const url = URL.createObjectURL(blob);
  try {
    return await new Promise<HTMLImageElement>((resolve, reject) => {
      const image = new Image();
      image.onload = () => {
        setTimeout(() => resolve(image), is_iOS ? 200 : 0);
      };
      image.onerror = reject;
      image.src = url;
    });
  } finally {
    URL.revokeObjectURL(url);
  }
}
