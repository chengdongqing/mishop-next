import { ICampaignLayer, ICampaignProduct } from "@pod/types/campaign";
import { calculateCosSinValues } from "@pod/utils/geometry";

export default function normalizeProductImages(product: ICampaignProduct) {
  return product.images.map((image) => {
    if (image.config?.length) {
      image.layers = image.config
        .sort((a, b) => Number(b.sort) - Number(a.sort))
        .map((item) => {
          const json = item.json!;

          // 将缩放值应用到尺寸
          if (json.scaleX !== 1) {
            json.width *= json.scaleX;
          }
          if (json.scaleY !== 1) {
            json.height *= json.scaleY;
          }

          // 同时存在缩放和角度时进行特别处理
          if (json.angle && (json.scaleX !== 1 || json.scaleY !== 1)) {
            const { cosTheta, sinTheta } = calculateCosSinValues(json.angle);
            const centerX = json.left - json.width / 2;
            const centerY = json.top - json.height / 2;
            const relativeLeft = json.left - centerX;
            const relativeTop = json.top - centerY;
            const rotatedLeft = relativeLeft * cosTheta - relativeTop * sinTheta;
            const rotatedTop = relativeLeft * sinTheta + relativeTop * cosTheta;
            json.left = rotatedLeft + centerX;
            json.top = rotatedTop + centerY;
          }

          // 取消缩放的概念
          if (json.scaleX !== 1) {
            json.scaleX = 1;
          }
          if (json.scaleY !== 1) {
            json.scaleY = 1;
          }

          // 默认设计id
          const defaultArtworkId = product.print[0].template_id;

          return {
            id: item.id,
            title: item.name,
            visible: true,
            type: item.type,
            url: json.src,
            artwork_id: json.artwork_id || defaultArtworkId,
            rect: {
              width: json.width,
              height: json.height,
              angle: json.angle,
              left: json.left,
              top: json.top,
            },
            opacity: json.opacity,
            mask_enabled: json.mask_enabled,
            mask_position: json.mask_position,
            sample_region: json.sample_region,
            perspective_enabled: json.perspective_enabled,
            perspective_transform: json.perspective_transform,
          } as ICampaignLayer;
        });
    }
    return image;
  });
}
