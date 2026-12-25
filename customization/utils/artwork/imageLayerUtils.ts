import { ImageLayerOption } from "@pod/enums/layer";
import { IArtworkLayer, IArtworkLayerProperty } from "@pod/types/artwork";
import { Point, Position } from "@pod/types/common";
import { fetchFileAsBase64 } from "@pod/utils/file";
import { calculateCosSinValues } from "@pod/utils/geometry";
import { useDebounceFn, useUpdateEffect } from "ahooks";
import { useState } from "react";

export function calculateRelativePosition(A: Position, B: Position, angle: number): Point {
  // 计算两个矩形的中心点
  const centerA = {
    x: A.left + A.width / 2,
    y: A.top + A.height / 2,
  };
  const centerB = {
    x: B.left + B.width / 2,
    y: B.top + B.height / 2,
  };

  const deltaXPrime = centerB.x - centerA.x;
  const deltaYPrime = centerB.y - centerA.y;

  // 计算逆向旋转后的位置
  const { cosTheta, sinTheta } = calculateCosSinValues(angle);
  const deltaX = deltaXPrime * cosTheta + deltaYPrime * sinTheta;
  const deltaY = -deltaXPrime * sinTheta + deltaYPrime * cosTheta;

  return {
    x: deltaX - (B.width / 2 - A.width / 2),
    y: deltaY - (B.height / 2 - A.height / 2),
  };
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
  let reposition = tools.__reposition || {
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
        targetLayer.tools.__reposition || targetLayer.tools.clipart_reposition;

      switch (targetLayerOption) {
        // 处理剪贴画/剪贴画组的显示方式
        case ImageLayerOption.CLIPART:
        case ImageLayerOption.CLIPART_GROUP:
          // 有重新定位时，取重新定位的那组图片的宽高比
          if (targetLayerReposition) {
            const scale = targetLayerReposition.width / targetLayer.tools.width;
            const aspectRatio = targetLayerReposition.height / targetLayerReposition.width;

            // 共享重新定位信息
            reposition = {
              width: tools.width * scale,
              height: tools.width * scale * aspectRatio,
              top: targetLayerReposition.top,
              left: targetLayerReposition.left,
              angle: targetLayerReposition.angle,
            };
          }
          // 没有重新定位时，取共享图的宽高比
          else {
            const aspectRatio = targetLayer.tools.height / targetLayer.tools.width;
            reposition.height = tools.width * aspectRatio;
          }
          break;
        // 处理上传的图片的显示方式
        case ImageLayerOption.UPLOAD_PHOTO:
          reposition.height =
            (tools.__width ?? tools.width) * (targetLayer.tools.height / targetLayer.tools.width);
          clipEnabled = true;
      }
    }
  }

  // 合成定位信息
  const width = reposition.width || tools.width,
    height = reposition.height || tools.height,
    left = tools.left + reposition.left,
    top = tools.top + reposition.top,
    angle = tools.angle + (reposition.angle || 0),
    scaleX = tools.flipX ? -1 : 1,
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
