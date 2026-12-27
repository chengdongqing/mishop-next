import { useArtworkMockupContext } from "@pod/contexts/artwork/ArtworkMockupContext";
import { ImageLayerOption } from "@pod/enums/layer";
import { IArtworkLayer } from "@pod/types/artwork";
import {
  calculateRect,
  calculateRelativePosition,
  findSharedLayer,
  isCustomShapeEnabled,
  isRepositionEnabled,
  useImageUrl,
} from "@pod/utils/artwork/imageLayerUtils";
import { generateId } from "@pod/utils/common";
import { useMemo } from "react";
import { CharImages, MapMarkerIcon } from "./ImageLayer";

interface ImageLayerProps {
  layer: IArtworkLayer;

  // 是否显示虚线边框
  bordered?: boolean;
}

/**
 * 依赖共享的图片图层
 */
export const SharedImageLayer = function ({ layer, bordered }: ImageLayerProps) {
  const { tools, property } = layer;
  const { layers, borderedLayerId } = useArtworkMockupContext();
  const {
    width,
    height: initialHeight,
    left,
    top,
    angle,
    scaleX,
    scaleY,
    clipEnabled,
  } = calculateRect(layer, layers);
  let height = initialHeight;

  // 依赖的图层
  const sharedLayer = useMemo(() => {
    return findSharedLayer(layers, property);
  }, [layers, property]);

  const currentLayer = sharedLayer || layer;
  const currentProperty = sharedLayer?.property || property;
  const isMap = currentProperty.individuation_image?.option === ImageLayerOption.MAP;

  // 获取图片地址
  const url = useImageUrl(currentLayer);

  // 共享地图时，宽高比要一致
  if (isMap) {
    const scale1 = tools.height / tools.width;
    const tools1 = sharedLayer!.tools;
    const scale2 = tools1.height / tools1.width;

    if (scale1 !== scale2) {
      height = width * scale2;
    }
  }

  // 是否显示边框
  const finalBordered =
    bordered ||
    (borderedLayerId && (borderedLayerId === layer.id || borderedLayerId === sharedLayer?.id));

  // 是否启用自定义形状裁剪
  const customShapeEnabled = isCustomShapeEnabled(currentProperty);
  // 是否启用重新定位
  const repositionEnabled = isRepositionEnabled(currentProperty);

  // 遮罩id
  const maskId = (customShapeEnabled || repositionEnabled) && `mask_${generateId()}`;
  // 图片共享裁剪需要的形状路径id
  const clipPathId = clipEnabled && !repositionEnabled && `clip-path_${generateId()}`;
  // 阴影滤镜id
  const shadowFilterId = tools.shadowEnabled && `shadow-filter_${generateId()}`;

  if (!url || width < 0 || height < 0) {
    return null;
  }

  // 计算图片上传重新定位后的相对位置
  const relativePosition =
    !repositionEnabled || tools.__left === undefined || tools.__top === undefined
      ? null
      : calculateRelativePosition(
          {
            left,
            top,
            width,
            height,
          },
          {
            left: tools.__left,
            top: tools.__top,
            width: tools.__width!,
            height: tools.__height!,
          },
          sharedLayer ? (tools.__angle ?? tools.angle) : angle,
        );

  return (
    <>
      <defs>
        {clipPathId && (
          <clipPath id={clipPathId}>
            <rect width={tools.width} height={tools.height} />
          </clipPath>
        )}
        {maskId && (
          <mask id={maskId} style={{ maskType: "alpha" }}>
            {customShapeEnabled ? (
              /* 自定义形状遮罩 */
              <image
                width={isMap ? width : tools.width}
                height={isMap ? height : tools.height}
                preserveAspectRatio={"none"}
                href={(function () {
                  if (isMap) {
                    return currentLayer.url;
                  }

                  const customShape = currentProperty.imageUpload?.customShape;
                  return customShape?.type === 1
                    ? customShape?.libraryShapeUrl
                    : customShape?.uploadShapeUrl;
                })()}
              />
            ) : (
              /* 可见区域遮罩 */
              <rect
                width={tools.width}
                height={tools.height}
                fill={"white"}
                stroke={"red"}
                strokeWidth={1}
              />
            )}
          </mask>
        )}
        {shadowFilterId && (
          <filter
            id={shadowFilterId}
            x="-50%"
            y="-50%"
            width="200%"
            height="200%"
            colorInterpolationFilters="sRGB"
            filterUnits="objectBoundingBox"
          >
            <feDropShadow
              dx={tools.shadowX}
              dy={tools.shadowY}
              stdDeviation={tools.shadowBlur}
              floodColor={tools.shadowColor}
            />
          </filter>
        )}
      </defs>
      <g filter={shadowFilterId ? `url(#${shadowFilterId})` : undefined}>
        <g
          transform={`translate(${left} ${top}) rotate(${angle}) scale(${scaleX} ${scaleY})`}
          transformOrigin={`${width / 2} ${height / 2}`}
          mask={maskId ? `url(#${maskId})` : undefined}
        >
          <g
            transform={
              relativePosition
                ? `
                translate(${relativePosition.x} ${relativePosition.y}) 
                rotate(${tools.__angle !== undefined ? (sharedLayer ? tools.__angle : tools.__angle - angle) : 0})
              `
                : undefined
            }
            transformOrigin={`${(tools.__width ?? width) / 2} ${(tools.__height ?? height) / 2}`}
          >
            {currentProperty.individuation_image?.option === ImageLayerOption.IMAGE_TEXT ? (
              <CharImages tools={layer.tools} imageText={currentProperty.imageText!} />
            ) : (
              <image
                key={url}
                href={url}
                width={tools.__width ?? width}
                height={
                  sharedLayer?.property.individuation_image?.option !==
                  ImageLayerOption.UPLOAD_PHOTO
                    ? height
                    : undefined
                }
                preserveAspectRatio={"none"}
                clipPath={clipPathId ? `url(#${clipPathId})` : undefined}
              />
            )}

            {isMap && (
              <MapMarkerIcon map={currentProperty.map!} layerWidth={width} layerHeight={height} />
            )}
          </g>

          {/* 边界线 */}
          {finalBordered && (
            <rect
              width={tools.width}
              height={tools.height}
              fill={"none"}
              stroke={"#222"}
              strokeWidth={1}
              strokeDasharray={4}
            />
          )}
        </g>
      </g>
    </>
  );
};
