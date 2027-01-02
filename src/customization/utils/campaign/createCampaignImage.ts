import { mockupSampleCrop } from "@/modules/customization/mockup-sample";
import type { ArtworkEngine } from "@/contexts/artwork-engine";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { ICampaignProductImage } from "@pod/types/campaign";

import { IFormGroup } from "@pod/types/preview";
import { createArtworkPaintSource } from "@pod/utils/artwork/createArtworkCanvas";
import { canvasToBlob, createCanvas, loadImage } from "@pod/utils/file";

import { CompositePainter, type CompositeLayer } from "render-lattice/canvas";

interface Props {
  artworks: IArtwork[];
  layers: Record<number, IArtworkLayer[]>;
  formGroups: Record<number, IFormGroup[]>;
  productImage: ICampaignProductImage;
  quality?: number;
  engine?: ArtworkEngine;
}

export async function createCampaignImage({ productImage, ...props }: Props) {
  const { artworks, quality } = props;

  // 创建模型图片
  const artworkImages: Record<number, HTMLImageElement | HTMLCanvasElement | OffscreenCanvas> = {};
  try {
    for (const artwork of artworks) {
      const capture = {
        artwork,
        layers: props.layers[artwork.id],
        formGroups: props.formGroups[artwork.id],
        engine: props.engine,
      };
      artworkImages[artwork.id] = await createArtworkPaintSource(capture);
    }
  } catch (error) {
    console.error("创建预览图失败", error);
  }

  // 加载商品图片
  const productImageEl = await loadImage(productImage.image_url);
  // 合成最终效果的canvas
  const campaignCanvas = createCanvas(productImageEl.width, productImageEl.height);
  const width = campaignCanvas.width;
  const height = campaignCanvas.height;

  const campaignCtx = campaignCanvas.getContext("2d")!;

  const layers: CompositeLayer[] = [
    {
      x: 0,
      y: 0,
      width,
      height,
      source: productImageEl,
      fit: "stretch",
      overlay: productImage.background_color ? { fill: productImage.background_color } : undefined,
    },
  ];
  // MiShop stores the front-most layer first; the native compositor accepts
  // back-to-front frames. Keep authored origin and print fit as before.
  for (const layer of [...(productImage.layers ?? [])].reverse()) {
    if (layer.visible === false || layer.opacity === 0) continue;
    const rect = layer.rect;
    if (!(rect.width > 0 && rect.height > 0)) continue;
    const x =
      rect.left -
      (rect.originX === "center" ? rect.width / 2 : rect.originX === "right" ? rect.width : 0);
    const y =
      rect.top -
      (rect.originY === "center" ? rect.height / 2 : rect.originY === "bottom" ? rect.height : 0);
    let source: CanvasImageSource, sourceSize: { width: number; height: number } | undefined;
    if (layer.type === "image") source = await loadImage(layer.url);
    else {
      const artwork = layer.artwork_id
        ? artworks.find((item) => item.id === layer.artwork_id)
        : artworks[0];
      if (!artwork) continue;
      source = artworkImages[artwork.id];
      if (!source) throw Error("Artwork preview unavailable");
      sourceSize = { width: artwork.width, height: artwork.high };
    }
    layers.push({
      x,
      y,
      width: rect.width,
      height: rect.height,
      rotation: rect.angle,
      opacity: layer.opacity ?? 1,
      source,
      sourceSize,
      crop: layer.type === "print" ? mockupSampleCrop(layer.sample_region, sourceSize) : undefined,
      fit: layer.type === "image" ? "stretch" : "contain",
      mask: layer.mask_enabled ? layer.mask_position : undefined,
      perspective: layer.perspective_enabled ? layer.perspective_transform : undefined,
    });
  }
  const painter = new CompositePainter();
  try {
    if (layers.some((layer) => layer.perspective)) await painter.prepareGPU();
    painter.draw(campaignCtx, layers, { maxDimension: 12000, maxPixels: 40_000_000 });
    return {
      artworks: artworkImages,
      campaign: await canvasToBlob(campaignCanvas, undefined, quality),
    };
  } finally {
    painter.dispose();
    campaignCanvas.width = campaignCanvas.height = 0;
  }
}
