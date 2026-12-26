import { renderNativeMockupImage } from "@/modules/customization/native-mockup-raster";
import type { NativeMockupComposition } from "@/modules/customization/native-mockup";
import { canvasToBlob } from "@pod/utils/file";
import type { NativeArtworkRaster } from "./NativeArtworkRasterBridge";

export const EFFECT_PREVIEW_MAX_SIDE = 1024;
/** A single actual current composed model, or the selected original design if
 * no model applies. Never stores a screenshot, catalog placeholder or all thumbnails. */
export async function captureEffectPreview(
  source: NativeArtworkRaster,
  composition: NativeMockupComposition | undefined,
  artworkId: number,
) {
  const ids = composition
    ? [
        ...new Set(
          composition.layers.flatMap((layer) =>
            layer.type === "image" || layer.visible === false || !layer.opacity
              ? []
              : [layer.artworkId],
          ),
        ),
      ]
    : [artworkId];
  if (!source.snapshot || !ids.length || ids.some((id) => !Number.isSafeInteger(id) || id < 1))
    throw Error("Artwork preview not ready");
  const frozen = source.snapshot(ids),
    canvases = new Set<HTMLCanvasElement | OffscreenCanvas>();
  const raster = async (id: number) => {
    const canvas = await frozen(id);
    canvases.add(canvas);
    return canvas;
  };
  try {
    if (composition)
      return await renderNativeMockupImage(composition, raster, 0.76, EFFECT_PREVIEW_MAX_SIDE);
    const sourceCanvas = await raster(artworkId),
      scale = Math.min(
        1,
        EFFECT_PREVIEW_MAX_SIDE / Math.max(sourceCanvas.width, sourceCanvas.height),
      );
    const canvas = document.createElement("canvas");
    canvases.add(canvas);
    canvas.width = Math.max(1, Math.round(sourceCanvas.width * scale));
    canvas.height = Math.max(1, Math.round(sourceCanvas.height * scale));
    const context = canvas.getContext("2d");
    if (!context) throw Error("Artwork preview not ready");
    context.drawImage(sourceCanvas, 0, 0, canvas.width, canvas.height);
    return await canvasToBlob(canvas, "image/webp", 0.76);
  } finally {
    for (const canvas of canvases) {
      canvas.width = 0;
      canvas.height = 0;
    }
  }
}
