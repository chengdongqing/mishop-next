import type { ArtworkEngine } from "@/contexts/artwork-engine";
import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import type { ICampaignProductImage } from "@pod/types/campaign";
import { BoundingRect, Position } from "@pod/types/common";
import { IFormGroup } from "@pod/types/preview";
import { createArtworkPaintSource } from "@pod/utils/artwork/createArtworkCanvas";
import { canvasToBlob, createCanvas, loadImage } from "@pod/utils/file";
import { degreesToRadians } from "@pod/utils/geometry";
import { NativePerspectivePainter } from "@/modules/customization/native-mockup-perspective-paint";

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

  // 填充背景颜色
  if (productImage.background_color) {
    campaignCtx.save();
    campaignCtx.fillStyle = productImage.background_color;
    campaignCtx.fillRect(0, 0, width, height);
    campaignCtx.restore();
  }

  // 绘制商品图片
  campaignCtx.drawImage(productImageEl, 0, 0, width, height);

  // Compose model content using the same local homography as the live model.
  // One projector instance reuses its GPU resources (or native 2D mesh) across
  // layers and is disposed once the export has copied the final pixels.
  const projector = new NativePerspectivePainter();
  try {
    if (productImage.layers) {
      for (let i = productImage.layers.length - 1; i >= 0; i--) {
        const layer = productImage.layers[i];
        if (layer.visible === false || layer.opacity === 0) continue;
        const rect = locateLayer(layer.rect);
        if (!(rect.width > 0 && rect.height > 0)) continue;
        let image: CanvasImageSource;
        let position: Position;
        if (layer.type === "image") {
          image = await loadImage(layer.url);
          position = { left: 0, top: 0, width: rect.width, height: rect.height };
        } else {
          const artwork = layer.artwork_id
            ? artworks.find((item) => item.id === layer.artwork_id)
            : artworks[0];
          if (!artwork) continue;
          image = artworkImages[artwork.id];
          if (!image) throw Error("Artwork preview unavailable");
          // Native model displays the entire artwork with aspect-ratio meet,
          // whether flat or projected. Never stretch its text/image content.
          position = calculateArtworkPosition(artwork, { ...rect, left: 0, top: 0 });
        }
        campaignCtx.save();
        try {
          campaignCtx.globalAlpha = Math.max(0, Math.min(1, layer.opacity ?? 1));
          campaignCtx.translate(rect.left + rect.width / 2, rect.top + rect.height / 2);
          campaignCtx.rotate(degreesToRadians(rect.angle));
          campaignCtx.translate(-rect.width / 2, -rect.height / 2);
          const mask = layer.mask_enabled ? layer.mask_position : undefined;
          const perspective = layer.perspective_enabled ? layer.perspective_transform : undefined;
          if (perspective) {
            // Mask in the unwarped layer-local coordinate space, then warp
            // exactly once. Opacity and rotation apply only to the destination.
            const source = prepareLocalLayer(image, rect, position, mask);
            try {
              const projected = projector.draw(source, perspective, rect.width, rect.height, 1, {
                maxDimension: 12000,
                maxPixels: 40_000_000,
              });
              campaignCtx.drawImage(
                projected.canvas,
                projected.left,
                projected.top,
                projected.width,
                projected.height,
              );
            } finally {
              source.width = source.height = 0;
            }
          } else {
            if (mask) {
              campaignCtx.beginPath();
              campaignCtx.rect(mask.left, mask.top, mask.width, mask.height);
              campaignCtx.clip();
            }
            campaignCtx.drawImage(
              image,
              position.left,
              position.top,
              position.width,
              position.height,
            );
          }
        } finally {
          campaignCtx.restore();
        }
      }
    }
  } finally {
    projector.dispose();
  }

  return {
    artworks: artworkImages,
    campaign: await canvasToBlob(campaignCanvas, undefined, quality),
  };
}

function calculateArtworkPosition(artwork: IArtwork, rect: BoundingRect): Position {
  // 先比较宽高比，兼容后期修改模型宽高的情况
  const { width: rectWidth, height: rectHeight, left, top } = rect;
  const { width: artworkWidth, high: artworkHeight } = artwork;

  // 宽高比
  const rectRatio = rectWidth / rectHeight;
  const artworkRatio = artworkWidth / artworkHeight;

  // 绘制宽高及偏移量
  let drawWidth, drawHeight;
  let offsetX = 0,
    offsetY = 0;

  // 宽度更大，以高度为基准缩放
  if (rectRatio > artworkRatio) {
    drawHeight = rectHeight;
    drawWidth = artworkRatio * drawHeight;
    offsetX = (rectWidth - drawWidth) / 2; // 水平居中
  } else {
    drawWidth = rectWidth;
    drawHeight = drawWidth / artworkRatio;
    offsetY = (rectHeight - drawHeight) / 2; // 垂直居中
  }

  return {
    left: left + offsetX,
    top: top + offsetY,
    width: drawWidth,
    height: drawHeight,
  };
}

/** Normalize origin to the layer rectangle, matching the native mockup geometry. */
function locateLayer(rect: BoundingRect): BoundingRect {
  return {
    ...rect,
    left:
      rect.left -
      (rect.originX === "center" ? rect.width / 2 : rect.originX === "right" ? rect.width : 0),
    top:
      rect.top -
      (rect.originY === "center" ? rect.height / 2 : rect.originY === "bottom" ? rect.height : 0),
  };
}

/** Local texture only, rather than allocating a product-sized texture per layer.
 * Cap large temporary rasters at the same limits as native mockup assets. */
function prepareLocalLayer(
  image: CanvasImageSource,
  rect: BoundingRect,
  position: Position,
  mask?: Position,
) {
  const scale = Math.min(
    1,
    12000 / Math.max(rect.width, rect.height),
    Math.sqrt(40_000_000 / (rect.width * rect.height)),
  );
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.ceil(rect.width * scale));
  canvas.height = Math.max(1, Math.ceil(rect.height * scale));
  const ctx = canvas.getContext("2d");
  if (!ctx) throw Error("Perspective texture unavailable");
  ctx.scale(canvas.width / rect.width, canvas.height / rect.height);
  if (mask) {
    ctx.beginPath();
    ctx.rect(mask.left, mask.top, mask.width, mask.height);
    ctx.clip();
  }
  ctx.drawImage(image, position.left, position.top, position.width, position.height);
  return canvas;
}
