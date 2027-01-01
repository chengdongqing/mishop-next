import { shadowPaint } from "@pod/utils/artwork/shadow";
import { useEditor } from "@pod/contexts/artwork/ArtworkEditorContext";
import { ImageLayerOption } from "@pod/enums/layer";
import { ImageLayer as ImageLayer1 } from "@pod/layers";
import { IArtworkLayer, IEditorClipartReposition, MapOption } from "@pod/types/artwork";
import { BoundingRect } from "@pod/types/common";
import { MapWidth } from "@pod/utils/mapbox";
import React, { memo, useId } from "react";
import { LayerPlaceholder } from "../controls/layer-control";
import { calculateTranslate } from "../utils";

interface ImageLayerProps {
  layer: IArtworkLayer;
  url?: string;
  snapshot?: string;
  zoom: number;
  cachedRect: BoundingRect | null;
  isActive: boolean;
  onClick: (layer: IArtworkLayer, e: React.MouseEvent<SVGRectElement>) => void;

  /* 性能优化专用 */
  left: number;
  top: number;
  width: number;
  height: number;
  angle: number;
  flipX?: boolean;
  flipY?: boolean;
  imageUploadType?: number;
  customShapeEnabled?: boolean;
  customShapeUrl?: string;
  option?: number;
  shadowEnabled?: boolean;
  shadowFollowLight?: boolean;
  shadowDistance?: number;
  shadowLighting?: IArtworkLayer["tools"]["shadowLighting"];
  shadowBlur?: number;
  shadowColor?: string;
  mapShowMarker?: boolean;
  mapMarkerIcon?: string;
  mapMarkerWidth?: number;
  mapMarkerHeight?: number;

  sharedLayer?: IArtworkLayer;
}

const ImageLayer = memo(function ImageLayer({
  layer,
  url,
  snapshot,
  zoom,
  cachedRect,
  isActive,
  onClick,
  sharedLayer,
}: ImageLayerProps) {
  const { tools, property } = layer;
  const { translateX, translateY } = calculateTranslate(layer, cachedRect, zoom);

  const currentLayer = sharedLayer || layer;
  const currentProperty = currentLayer.property;

  const width = (cachedRect?.width ?? tools.width) * zoom,
    height = (cachedRect?.height ?? tools.height) * zoom,
    angle = cachedRect?.angle ?? tools.angle,
    scaleX = tools.flipX ? -1 : 1,
    scaleY = tools.flipY ? -1 : 1;

  const svgId = useId().replace(/[^a-zA-Z0-9_-]/g, "");
  // 自定义形状裁剪
  const customShapeMaskId =
    isCustomShapeEnabled(layer, sharedLayer) && `editor-image-mask-${svgId}`;
  // 阴影滤镜
  const light = useEditor((state) =>
    tools.shadowFollowLight ? state.artwork?.plan_config?.materialLight : undefined,
  );
  const shadowFilterId = tools.shadowEnabled && `editor-image-shadow-${svgId}`;

  return url ? (
    <>
      <g pointerEvents="none" opacity={tools.opacity}>
        <defs>
          {customShapeMaskId && (
            <mask id={customShapeMaskId} style={{ maskType: "alpha" }}>
              <image
                width={width}
                height={height}
                preserveAspectRatio={"none"}
                href={(function () {
                  if (property.individuation_image?.option === ImageLayerOption.MAP) {
                    return layer.url;
                  }

                  const customShape = currentProperty.imageUpload?.customShape;
                  return customShape?.type === 1
                    ? customShape?.libraryShapeUrl
                    : customShape?.uploadShapeUrl;
                })()}
              />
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
              <feDropShadow {...shadowPaint(tools, light, 0, zoom)} />
            </filter>
          )}
        </defs>
        <g filter={shadowFilterId ? `url(#${shadowFilterId})` : undefined}>
          <g
            transform={`
            translate(${translateX} ${translateY})
            translate(${width / 2} ${height / 2})
            rotate(${angle})
            scale(${scaleX} ${scaleY})
            translate(${-width / 2} ${-height / 2})
          `}
            mask={customShapeMaskId ? `url(#${customShapeMaskId})` : undefined}
          >
            <image
              href={snapshot ?? url}
              width={width}
              height={height}
              preserveAspectRatio={"none"}
            />

            {property.individuation_image?.option === ImageLayerOption.MAP && (
              <MapMarkerIcon map={currentProperty.map} layerWidth={width} layerHeight={height} />
            )}
          </g>
        </g>
      </g>

      {/* 占位框 */}
      <LayerPlaceholder
        {...{
          layer,
          isActive,
          width,
          height,
          zoom,
          cachedRect,
          onClick(e) {
            onClick(layer, e);
          },
        }}
      />
    </>
  ) : null;
});

/**
 * 地图标记图标
 */
function MapMarkerIcon({
  map,
  layerWidth,
  layerHeight,
}: {
  map?: Partial<MapOption>;
  layerWidth: number;
  layerHeight: number;
}) {
  if (!map?.showMarker || !map.markerWidth || !map.markerHeight) {
    return null;
  }

  const href = map.markerIcon || ImageLayer1.mapMarkerIcon;

  const widthRatio = layerWidth / MapWidth;
  const heightRatio = layerHeight / (MapWidth * (map.aspectRatio ?? 1));
  const width = map.markerWidth * widthRatio;
  const height = map.markerHeight * heightRatio;

  // 计算图标位置：居中显示
  const x = layerWidth / 2 - width / 2;
  const y = layerHeight / 2 - height;

  return (
    <image x={x} y={y} width={width} height={height} href={href} preserveAspectRatio={"none"} />
  );
}

function isCustomShapeEnabled(layer: IArtworkLayer, sharedLayer: IArtworkLayer | undefined) {
  const property = (sharedLayer || layer).property;

  if (
    (property.individuation_image?.option === ImageLayerOption.UPLOAD_PHOTO ||
      (property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
        property.anotherLayer?.layer)) &&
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

  return layer.property.individuation_image?.option === ImageLayerOption.MAP;
}

/**
 * 正在重新定位的剪贴画
 */
export function RepositioningLayer({
  reposition,
  cachedRect,
  zoom,
}: {
  reposition: IEditorClipartReposition;
  cachedRect: BoundingRect | null;
  zoom: number;
}) {
  if (!reposition || !cachedRect) {
    return null;
  }

  const width = cachedRect.width * zoom;
  const height = cachedRect.height * zoom;
  const x = cachedRect.left * zoom - (cachedRect.originX === "center" ? width / 2 : 0);
  const y = cachedRect.top * zoom - (cachedRect.originY === "center" ? height / 2 : 0);

  return (
    <image
      href={reposition.clipartUrl}
      width={width}
      height={height}
      preserveAspectRatio="none"
      pointerEvents="none"
      transform={`translate(${x} ${y}) rotate(${cachedRect.angle} ${width / 2} ${height / 2})`}
    />
  );
}

export default ImageLayer;
