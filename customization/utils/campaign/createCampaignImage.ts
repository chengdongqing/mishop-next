import { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import { ICampaignLayer, ICampaignProductImage } from "@pod/types/campaign";
import { BoundingRect, Position } from "@pod/types/common";
import { IFormGroup } from "@pod/types/preview";
import { createArtworkImage } from "@pod/utils/artwork/createArtworkCanvas";
import { canvasToBlob, createCanvas, loadImage } from "@pod/utils/file";
import { degreesToRadians } from "@pod/utils/geometry";
import fx from "glfx";

interface Props {
  artworks: IArtwork[];
  layers: Record<number, IArtworkLayer[]>;
  formGroups: Record<number, IFormGroup[]>;
  productImage: ICampaignProductImage;
  quality?: number;
}

export async function createCampaignImage({ productImage, ...props }: Props) {
  const { artworks, quality } = props;

  // 创建模型图片
  const artworkImages: Record<number, HTMLImageElement> = {};
  try {
    for (const artwork of artworks) {
      artworkImages[artwork.id] = await createArtworkImage({
        artwork,
        layers: props.layers[artwork.id],
        formGroups: props.formGroups[artwork.id],
      });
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

  // 将商品图片、模型图片、其他图片合成最终的效果图
  if (productImage.layers) {
    for (let i = productImage.layers.length - 1; i >= 0; i--) {
      const layer = productImage.layers[i];
      const rect = layer.rect;
      const opacity = layer.opacity;

      campaignCtx.save();

      // 处理不透明度
      if (opacity && opacity < 1) {
        campaignCtx.globalAlpha = opacity;
      }

      // 处理旋转
      if (rect.angle) {
        const centerX = rect.originX === "center" ? rect.left : rect.left + rect.width / 2;
        const centerY = rect.originY === "center" ? rect.top : rect.top + rect.height / 2;

        campaignCtx.translate(centerX, centerY);
        campaignCtx.rotate(degreesToRadians(rect.angle));
        campaignCtx.translate(-centerX, -centerY);
      }

      // 绘制普通图片
      if (layer.type === "image") {
        const image = await loadImage(layer.url);
        campaignCtx.drawImage(image, rect.left, rect.top, rect.width, rect.height);
      }
      // 绘制模型图片
      else {
        const artwork = layer.artwork_id
          ? artworks.find((item) => item.id === layer.artwork_id)!
          : artworks[0];
        if (!artwork) {
          continue;
        }

        let artworkImage: HTMLImageElement | HTMLCanvasElement = artworkImages[artwork.id];

        const perspectiveEnabled = layer.perspective_enabled && layer.perspective_transform;

        const maskEnabled = layer.mask_enabled && layer.mask_position;

        // 处理遮罩
        // - 如果开启了透视，则遮罩逻辑在 generatePerspectiveCanvas 内部处理
        // - 否则直接裁剪指定区域
        if (maskEnabled && !perspectiveEnabled) {
          const mp = layer.mask_position!;
          campaignCtx.beginPath();
          campaignCtx.rect(rect.left + mp.left, rect.top + mp.top, mp.width, mp.height);
          campaignCtx.clip();
        }

        // 处理透视
        if (perspectiveEnabled) {
          artworkImage = generatePerspectiveCanvas(productImageEl, artworkImage, layer);
        }

        // 计算绘制的位置
        const position = perspectiveEnabled
          ? {
              left: 0,
              top: 0,
              width: productImageEl.width,
              height: productImageEl.height,
            }
          : calculateArtworkPosition(artwork, rect);

        // 将artwork图片/画布绘制到campaign画布
        campaignCtx.drawImage(
          artworkImage,
          position.left,
          position.top,
          position.width,
          position.height,
        );
      }

      campaignCtx.restore();
    }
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

/**
 * 使用 glfx.js 生成透视扭曲图像，支持抗锯齿和裁剪
 *
 * @param productImage 背景图像 (用于确定画布尺寸)
 * @param image 待变换的图像图层
 * @param layer 图层配置数据
 * @returns 包含最终扭曲图像的 Canvas 元素
 */
function generatePerspectiveCanvas(
  productImage: HTMLImageElement,
  image: HTMLImageElement,
  layer: ICampaignLayer,
) {
  const pt = layer.perspective_transform;
  const rect = layer.rect;

  // 检查透视变换数据是否缺失
  if (!pt) {
    throw new Error("Perspective transform data is missing.");
  }

  // --- 滤镜配置 ---
  // 锐化通常用于补偿 glfx 透视变换带来的轻微模糊
  const sharpenRadius: number = 0.5;
  const sharpenAmount: number = 0.5;
  const blurRadius: number = 0.0; // 如果锐化不足以处理边缘锯齿，可尝试 0.1-0.5

  // 初始化 glfx 画布，并设置尺寸与产品图一致
  const canvas = fx.canvas();
  canvas.width = productImage.width;
  canvas.height = productImage.height;

  // 创建一个临时的 2D Canvas (作为 WebGL 纹理的输入源)
  const tempCanvas = createCanvas(productImage.width, productImage.height);
  const tempCtx = tempCanvas.getContext("2d")!;

  // 确保背景透明，避免出现颜色残留问题
  tempCtx.clearRect(0, 0, tempCanvas.width, tempCanvas.height);

  // 裁剪/遮罩逻辑 (2D 预处理) ---
  const maskEnabled = !!(layer.mask_enabled && layer.mask_position);
  if (maskEnabled) {
    const mp = layer.mask_position!;

    tempCtx.save();
    tempCtx.beginPath();

    // 定义裁剪矩形 (相对于整个画布的坐标: 图层位置 + 遮罩偏移量)
    tempCtx.rect(rect.left + mp.left, rect.top + mp.top, mp.width, mp.height);
    // 应用裁剪
    tempCtx.clip();
  }

  // 将图层图像绘制到临时画布上 (仅在裁剪区域内可见)
  tempCtx.drawImage(image, rect.left, rect.top, rect.width, rect.height);

  // 恢复 2D 上下文状态，移除裁剪限制
  if (maskEnabled) {
    tempCtx.restore();
  }

  // 从预处理后的 2D 画布创建 glfx 纹理
  const texture = canvas.texture(tempCanvas);

  // 定义变换坐标
  // 'before': 原始四边形 (图像在临时画布上的矩形区域)
  const before: number[] = [
    rect.left,
    rect.top,
    rect.left + rect.width,
    rect.top,
    rect.left + rect.width,
    rect.top + rect.height,
    rect.left,
    rect.top + rect.height,
  ];

  // 'after': 目标四边形 (基于图层位置 + 透视偏移量)
  const after: number[] = [
    rect.left + pt.tl.x,
    rect.top + pt.tl.y,
    rect.left + pt.tr.x,
    rect.top + pt.tr.y,
    rect.left + pt.br.x,
    rect.top + pt.br.y,
    rect.left + pt.bl.x,
    rect.top + pt.bl.y,
  ];

  // 应用透视扭曲
  let filterChain = canvas.draw(texture).perspective(before, after);

  // 后处理：抗锯齿/锐化
  if (sharpenRadius > 0 && sharpenAmount > 0) {
    filterChain = filterChain.unsharpMask(sharpenRadius, sharpenAmount);
  } else if (blurRadius > 0) {
    filterChain = filterChain.triangleBlur(blurRadius);
  }

  // 最终渲染到 glfx 画布
  filterChain.update();

  return canvas;
}
