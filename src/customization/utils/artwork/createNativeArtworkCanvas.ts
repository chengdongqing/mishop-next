import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { IFormGroup } from "@pod/types/preview";
import { ImageLayerOption } from "@pod/enums/layer";
import { getArtworkRasterSize } from "./artworkRasterSize";
import filterLayers from "./filterLayers";
import { convertLayerAssets } from "./artwork-raster-assets";
import { findSharedLayer } from "./imageLayerUtils";
import { describeNativeArtworkLayer } from "@pod/components/ArtworkCanvas/native-artwork-layer";
import { MishopCanvasSession } from "@pod/rendering/mishop-adapter/canvas-session";
import type { LayerPaint } from "@pod/components/ArtworkCanvas/paint";
import { fetchFileAsBase64 } from "@pod/utils/file";
import { loadFont } from "@pod/utils/text";
import { cloneDeep } from "lodash";

export interface ArtworkRasterProps {
  artwork: IArtwork;
  layers: IArtworkLayer[];
  formGroups: IFormGroup[];
  isApplyRenderToCanvas?: boolean;
  rasterScale?: number;
  strictAssets?: boolean;
}

/** Capture from exactly the same authored layer descriptors as the native
 * live surface. Do not mount React, build SVG, serialize DOM, or read back a
 * display-sized canvas. Output dimensions follow the established export cap. */
export async function createNativeArtworkCanvas({
  artwork,
  layers: sourceLayers,
  formGroups,
  isApplyRenderToCanvas,
  rasterScale = 1,
  strictAssets = false,
}: ArtworkRasterProps) {
  const layers = cloneDeep(sourceLayers);
  const visible = filterLayers(
    Array.from(layers).sort((a, b) => a.index_layer - b.index_layer),
    formGroups,
  );
  // A visible shared-image layer can consume an asset on a hidden image layer.
  // Embed exactly those dependencies as well, without mutating the form draft.
  const required = new Set(visible);
  for (const layer of required) {
    if (
      layer.type === "image" &&
      layer.property.individuation_image?.option === ImageLayerOption.SHARE_LAYER
    ) {
      const source = findSharedLayer(layers, layer.property);
      if (source) required.add(source);
    }
  }
  const controller = new AbortController();
  const embedded = new Map<string, Promise<string>>();
  const decoded = new Map<string, Promise<HTMLImageElement>>();
  const embed = (url: string) => {
    let pending = embedded.get(url);
    if (!pending) {
      pending = fetchFileAsBase64(url, controller.signal);
      embedded.set(url, pending);
    }
    return pending;
  };
  const decode = (url: string) => {
    let pending = decoded.get(url);
    if (!pending) {
      pending = (async () => {
        const image = new Image();
        // Only data URIs can enter the captured canvas, preserving its origin-
        // clean state for WebP/PNG export even when source images are remote.
        image.src = url.startsWith("data:") ? url : await embed(url);
        await image.decode();
        if (!image.naturalWidth || !image.naturalHeight)
          throw Error("Artwork resource unavailable");
        return image;
      })();
      decoded.set(url, pending);
    }
    return pending;
  };
  const commands: LayerPaint[] = [];
  const engineSession = new MishopCanvasSession();
  try {
    await Promise.all(
      Array.from(required, async (layer) => {
        await convertLayerAssets(layer, strictAssets, async (url, kind = "image") => {
          const local = await embed(url);
          if (strictAssets && kind === "image") await decode(local);
          return local;
        });
        if (strictAssets && layer.tools.fontUrl && layer.tools.fontFamily)
          await loadFont(layer.tools.fontFamily, layer.tools.fontUrl, true);
      }),
    );
    const specs = visible.flatMap((layer) => {
      const spec = describeNativeArtworkLayer(layer, {
        layers,
        light: artwork.plan_config?.materialLight,
        isApplyRenderToCanvas,
        clockKey: {},
        loadImage: decode,
        canvasSession: () => engineSession,
        sceneSize: { width: artwork.width, height: artwork.high },
      });
      return spec ? [spec] : [];
    });
    // Resolve all layers even on failure, so a successful sibling command can
    // always dispose its GPU textures and temporary mask surfaces.
    const prepared = await Promise.allSettled(
      specs.map(async (spec) => spec.prepare(controller.signal)),
    );
    for (const entry of prepared) if (entry.status === "fulfilled") commands.push(entry.value);
    if (strictAssets) {
      // Calendar and other live painters may deliberately omit a failed optional
      // graphic during interactive rendering. Strict capture must not silently
      // accept those failed decodes even if the painter itself resolves.
      const assets = await Promise.allSettled(decoded.values());
      if ([...prepared, ...assets].some((entry) => entry.status === "rejected"))
        throw Error("Artwork resource unavailable");
    }

    const { width, height } = getArtworkRasterSize(artwork.width, artwork.high, rasterScale);
    // Native painters use HTML-backed 2D scratch buffers; the output intentionally
    // uses a regular canvas as well, not a screen-size offscreen viewport.
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx || !canvas.width || !canvas.height) throw Error("Artwork canvas unavailable");
    ctx.scale(canvas.width / artwork.width, canvas.height / artwork.high);
    for (const entry of prepared) {
      if (entry.status === "rejected") {
        console.warn("Canvas artwork layer unavailable", entry.reason);
        continue;
      }
      ctx.save();
      try {
        // Like the legacy rasterized SVG, capture animated effects at their
        // authored initial phase rather than depending on the UI's frame clock.
        entry.value.draw(ctx, 0);
      } catch (error) {
        if (strictAssets) throw Error("Artwork resource unavailable");
        console.warn("Canvas artwork layer draw failed", error);
      } finally {
        ctx.restore();
      }
    }
    if (strictAssets) {
      // A tainted canvas must fail here, not later during checkout/preview upload.
      ctx.getImageData(0, 0, 1, 1);
    }
    return canvas;
  } finally {
    for (const command of commands) command.dispose?.();
    engineSession.dispose();
    controller.abort();
  }
}
