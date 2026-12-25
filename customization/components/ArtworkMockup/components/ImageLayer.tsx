import { useArtworkMockupContext } from "@pod/contexts/artwork/ArtworkMockupContext";
import { ImageLayerOption, ImageTextDirection } from "@pod/enums/layer";
import { ImageLayer as ImageLayer1 } from "@pod/layers";
import { IArtworkLayer, IArtworkLayerTools, ImageTextOption, MapOption } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import {
  calculateRect,
  calculateRelativePosition,
  isCustomShapeEnabled,
  isRepositionEnabled,
  useImageUrl,
} from "@pod/utils/artwork/imageLayerUtils";
import { generateId } from "@pod/utils/common";
import { MapWidth } from "@pod/utils/mapbox";
import { Point } from "mapbox-gl";
import { memo } from "react";

interface ImageLayerProps {
  layer: IArtworkLayer;

  // 性能优化专用
  url?: string;
  reposition?: BoundingRect;
  width?: number;
  height?: number;
  left?: number;
  top?: number;
  angle?: number;
  markerPixelPos?: Point;
  char_urls?: string[];

  // 是否显示虚线边框
  bordered?: boolean;
}

/**
 * 图片图层
 */
export const ImageLayer = memo(function ImageLayer({ layer, bordered }: ImageLayerProps) {
  const { tools, property } = layer;
  const { layers, borderedLayerId } = useArtworkMockupContext();
  const { width, height, left, top, angle, scaleX, scaleY, clipEnabled } = calculateRect(
    layer,
    layers,
  );

  // 获取图片地址
  const url = useImageUrl(layer);

  // 是否显示边框
  const finalBordered = bordered || (borderedLayerId && borderedLayerId === layer.id);

  // 是否启用自定义形状裁剪
  const customShapeEnabled = isCustomShapeEnabled(property);
  // 是否启用重新定位
  const repositionEnabled = isRepositionEnabled(property);

  // 遮罩id
  const maskId = (customShapeEnabled || repositionEnabled) && `mask_${generateId()}`;
  // 图片共享裁剪需要的形状路径id
  const clipPathId = clipEnabled && `clip-path_${generateId()}`;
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
          angle,
        );

  return (
    <>
      <defs>
        {clipPathId && (
          <clipPath id={clipPathId}>
            <rect width={width} height={height} />
          </clipPath>
        )}
        {maskId && (
          <mask id={maskId} style={{ maskType: "alpha" }}>
            {customShapeEnabled ? (
              /* 自定义形状遮罩 */
              <image
                width={width}
                height={height}
                preserveAspectRatio={"none"}
                href={(function () {
                  if (property.individuation_image?.option === ImageLayerOption.MAP) {
                    return layer.url;
                  }

                  const customShape = property.imageUpload?.customShape;
                  return customShape?.type === 1
                    ? customShape?.libraryShapeUrl
                    : customShape?.uploadShapeUrl;
                })()}
              />
            ) : (
              /* 可见区域遮罩 */
              <rect
                width={tools.width ?? width}
                height={tools.height ?? height}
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
                rotate(${tools.__angle !== undefined ? tools.__angle - angle : 0})
              `
                : undefined
            }
            transformOrigin={`${(tools.__width ?? width) / 2} ${(tools.__height ?? height) / 2}`}
          >
            {property.individuation_image?.option === ImageLayerOption.IMAGE_TEXT ? (
              <CharImages tools={tools} imageText={property.imageText!} />
            ) : (
              <image
                key={url}
                href={url}
                width={tools.__width ?? width}
                height={tools.__height ?? height}
                preserveAspectRatio={"none"}
                clipPath={clipPathId ? `url(#${clipPathId})` : undefined}
              />
            )}

            {property.individuation_image?.option === ImageLayerOption.MAP && (
              <MapMarkerIcon map={property.map!} layerWidth={width} layerHeight={height} />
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
});

/**
 * 地图标记图标
 */
export function MapMarkerIcon({
  map,
  layerWidth,
  layerHeight,
}: {
  map: Partial<MapOption>;
  layerWidth: number;
  layerHeight: number;
}) {
  if (!map.showMarker || !map.markerWidth || !map.markerHeight) {
    return null;
  }

  const href = map.markerIcon || ImageLayer1.mapMarkerIcon;

  const widthRatio = layerWidth / MapWidth;
  const heightRatio = layerHeight / (MapWidth * (map.aspectRatio ?? 1));

  const point = map.__place?.markerPixelPos;
  let { x, y } = point
    ? // 像素位置是相对于地图大小的，所以要计算相对于当前svg的位置
      {
        x: point.x * widthRatio,
        y: point.y * heightRatio,
      }
    : // 初始位置直接放中间
      {
        x: layerWidth / 2,
        y: layerHeight / 2,
      };

  const width = map.markerWidth * widthRatio;
  const height = map.markerHeight * heightRatio;

  // marker是以底部中心原点
  x -= width! / 2;
  y -= height!;

  return (
    <image x={x} y={y} width={width} height={height} href={href} preserveAspectRatio={"none"} />
  );
}

export function CharImages({
  tools,
  imageText: it,
}: {
  tools: IArtworkLayerTools;
  imageText: Partial<ImageTextOption>;
}) {
  const { width, height } = tools;
  const urls = it.__char_urls;

  if (!urls?.length) {
    return null;
  }

  function getX(i: number) {
    if (it.direction === ImageTextDirection.LTR) {
      return width * i + (it.spacing ?? 0) * i;
    } else if (it.direction === ImageTextDirection.RTL) {
      return -(width * i + (it.spacing ?? 0) * i);
    }
    return 0;
  }

  function getY(i: number) {
    if (it.direction === ImageTextDirection.TTB) {
      return height * i + (it.spacing ?? 0) * i;
    } else if (it.direction === ImageTextDirection.BTT) {
      return -(height * i + (it.spacing ?? 0) * i);
    }
    return 0;
  }

  return [...urls].reverse().map((url, i, reversedUrls) => {
    const originalIndex = reversedUrls.length - 1 - i;

    return (
      <image
        key={url + "_" + i}
        href={url}
        x={getX(originalIndex)}
        y={getY(originalIndex)}
        width={width}
        height={height}
        preserveAspectRatio={"none"}
      />
    );
  });
}
