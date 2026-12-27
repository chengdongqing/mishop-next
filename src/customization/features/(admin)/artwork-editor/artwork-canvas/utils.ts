import { LayerType } from "@pod/enums/layer";
import { IArtworkLayer } from "@pod/types/artwork";
import { BoundingRect, OriginX } from "@pod/types/common";

/**
 * 计算偏移
 */
export function calculateTranslate(
  layer: IArtworkLayer,
  cachedRect: BoundingRect | null,
  zoom: number,
) {
  const { tools } = layer;
  const left = (cachedRect?.left ?? tools.left) * zoom,
    top = (cachedRect?.top ?? tools.top) * zoom,
    width = (cachedRect?.width ?? tools.width) * zoom,
    height = (cachedRect?.height ?? tools.height) * zoom;

  let translateX = left,
    translateY = top;

  if (tools.originX === "center") {
    translateX = left - width / 2;
  }
  if (tools.originY === "center") {
    translateY = top - height / 2;
  }

  if (layer.type === "text") {
    // Text is anchored at its horizontal textAlign and vertical middle,
    // matching SVG text and TextRectControl (including imported layers).
    translateY = top - height / 2;
    if (tools.textAlign === "left") {
      translateX = left;
    } else if (tools.textAlign === "right") {
      translateX = left - width;
    } else {
      translateX = left - width / 2;
    }
  }

  return { translateX, translateY };
}

/**
 * 计算原点
 */
export function calculateTransformOrigin(textAlign: OriginX | undefined) {
  return `${textAlign || "center"} center`;
}

export const nonResizableLayerTypes: readonly LayerType[] = [
  LayerType.GROUP,
  LayerType.OPTION,
  LayerType.PRODUCT,
  LayerType.MUSIC,
];
