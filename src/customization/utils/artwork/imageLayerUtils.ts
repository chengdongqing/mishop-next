import { mapClipartPlacement, resolveClipartPlacement } from "./clipart-placement";
import { ImageLayerOption } from "@pod/enums/layer";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { mapUploadPlacement } from "./upload-placement";
import { fetchFileAsBase64 } from "@pod/utils/file";

import { useDebounceFn, useUpdateEffect } from "ahooks";
import { useState } from "react";

export { calculateRelativePosition, uploadRepositionToWorld } from "./upload-placement";

export function getUploadReposition(target: IArtworkLayer, source: IArtworkLayer = target) {
  return mapUploadPlacement(target.tools, source.tools);
}

export function isCustomShapeEnabled(property: Partial<IArtworkLayerProperty>) {
  if (
    property.individuation_image?.option === ImageLayerOption.UPLOAD_PHOTO &&
    property.imageUpload?.type !== 1
  ) {
    const customShape = property.imageUpload?.customShape;
    if (
      customShape?.enabled &&
      ((customShape.type === 1 && customShape.libraryShapeUrl) ||
        (customShape.type === 2 && customShape.uploadShapeUrl))
    ) {
      return true;
    }
  }

  return property.individuation_image?.option === ImageLayerOption.MAP;
}

export function isRepositionEnabled(property: Partial<IArtworkLayerProperty>) {
  return (
    property.individuation_image?.option === ImageLayerOption.UPLOAD_PHOTO &&
    property.imageUpload?.type === 3
  );
}

export function useImageUrl(layer: IArtworkLayer) {
  const {
    url,
    property: { individuation_image, map },
  } = layer;
  // 地图取位置快照
  const imageUrl = individuation_image?.option === ImageLayerOption.MAP ? map?.snapshot : url;

  const [url1, setUrl] = useState(imageUrl);

  const { run: toBase64 } = useDebounceFn(
    async () => {
      if (!imageUrl) {
        setUrl(undefined);
        return;
      }

      try {
        const res = await fetchFileAsBase64(imageUrl);
        if (res) {
          setUrl(res);

          // 这里赋值仅为了触发重新渲染
          layer.url = url;
        }
      } catch (e) {
        console.log("图片加载失败", imageUrl, e);
      }
    },
    {
      wait: 50,
    },
  );

  // 转base64仅为了优化切换图片时可能导致的闪烁，具体为什么闪烁，待进一步研究
  // 数据量大时转base64可能会导致性能问题
  useUpdateEffect(() => {
    toBase64();
  }, [imageUrl]);

  return url1;
}

export function calculateRect(layer: IArtworkLayer, layers: IArtworkLayer[]) {
  const { tools, property } = layer;

  // 重新定位信息
  let reposition = tools.__reposition
    ? { ...tools.__reposition }
    : {
        width: 0,
        height: 0,
        top: 0,
        left: 0,
        angle: 0,
      };

  // 是否裁剪
  let clipEnabled = false;

  // 处理图层共享的情况
  if (
    property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
    property.anotherLayer?.layer &&
    layer.__image_updated
  ) {
    // 查询共享图
    const targetLayer = layers.find((item) => {
      return item.layer_id === layer.property.anotherLayer?.layer;
    });

    if (targetLayer) {
      // 共享图的个性化选项
      const targetLayerOption = targetLayer.property.individuation_image?.option;
      const targetLayerReposition =
        targetLayer.tools.__reposition ??
        (targetLayerOption === ImageLayerOption.CLIPART
          ? targetLayer.tools.clipart_reposition
          : undefined);

      switch (targetLayerOption) {
        // 处理剪贴画/剪贴画组的显示方式
        case ImageLayerOption.CLIPART:
        case ImageLayerOption.CLIPART_GROUP:
          // 有重新定位时，取重新定位的那组图片的宽高比
          if (targetLayerReposition) {
            reposition = mapClipartPlacement(targetLayer.tools, tools, targetLayerReposition);
          }
          // 没有重新定位时，取共享图的宽高比
          else {
            const aspectRatio = targetLayer.tools.height / targetLayer.tools.width;
            reposition = {
              width: tools.width,
              height: tools.width * aspectRatio,
              left: 0,
              top: 0,
              angle: 0,
            };
          }
          break;
        // 处理上传的图片的显示方式
        case ImageLayerOption.UPLOAD_PHOTO:
          if (isRepositionEnabled(targetLayer.property)) {
            // The authored frame (mask) never grows with the uploaded photo.
            reposition = { width: tools.width, height: tools.height, top: 0, left: 0, angle: 0 };
            break;
          }
          reposition.height =
            (tools.__width ?? tools.width) * (targetLayer.tools.height / targetLayer.tools.width);
          clipEnabled = true;
      }
    }
  }

  // 合成定位信息
  const { width, height, left, top, angle } = resolveClipartPlacement(tools, {
    ...reposition,
    width: reposition.width || tools.width,
    height: reposition.height || tools.height,
  });
  const scaleX = tools.flipX ? -1 : 1,
    scaleY = tools.flipY ? -1 : 1;

  return {
    width,
    height,
    left,
    top,
    angle,
    scaleX,
    scaleY,
    clipEnabled,
  };
}

export function findSharedLayer(layers: IArtworkLayer[], property: Partial<IArtworkLayerProperty>) {
  return layers.find((item) => {
    return item.layer_id === property.anotherLayer?.layer;
  });
}
