import { ArtworkReference } from "@pod/components/ArtworkCanvas/ArtworkReference";
import { useImageSize } from "@pod/hooks/useImageSize";
import { IArtwork } from "@pod/types/artwork";
import { ICampaignLayer, ICampaignProductImage } from "@pod/types/campaign";
import { Size } from "@pod/types/common";
import { createPerspectiveMatrix3D } from "@pod/utils/geometry";
import { memo, useMemo } from "react";
import styles from "./CampaignMockup.module.css";

interface CampaignMockupProps {
  imageId: number;
  artwork: IArtwork | null;
  images: ICampaignProductImage[];
  containerSize: Size;
  idSuffix?: string;
}

export const CampaignMockup = ({
  imageId,
  artwork,
  images,
  containerSize,
  idSuffix,
}: CampaignMockupProps) => {
  const currentImage = useMemo(() => {
    return images.find((item) => item.id === imageId);
  }, [images, imageId]);

  const productImageSize = useImageSize(currentImage?.image_url);

  // 当前缩放比例
  const zoom = productImageSize
    ? Math.min(
        containerSize.width / productImageSize.width,
        containerSize.height / productImageSize.height,
      )
    : 1;

  // 图片小于容器大小时，计算偏移值
  const offsetX =
    zoom >= 1 && productImageSize?.width && productImageSize.width > containerSize.width
      ? (containerSize?.width - productImageSize?.width) / 2
      : 0;
  const offsetY =
    zoom >= 1 && productImageSize?.height && productImageSize.width > containerSize.width
      ? (containerSize?.height - productImageSize?.height) / 2
      : 0;

  return (
    artwork &&
    currentImage?.layers?.map((layer, index, arr) => (
      <CampaignLayer
        key={layer.id}
        layer={layer}
        zIndex={arr.length - index}
        zoom={zoom}
        offsetX={offsetX}
        offsetY={offsetY}
        artworkId={artwork.id}
        idSuffix={idSuffix}
      />
    ))
  );
};

interface CampaignLayerProps {
  layer: ICampaignLayer;
  zIndex: number;
  zoom: number;
  offsetX: number;
  offsetY: number;
  artworkId: number;
  idSuffix?: string;
}

const CampaignLayer = memo(
  ({ layer, zIndex, zoom, offsetX, offsetY, artworkId, idSuffix }: CampaignLayerProps) => {
    const { rect } = layer;

    // 遮罩位置
    const maskPosition =
      layer.mask_enabled &&
      layer.mask_position?.left !== undefined &&
      layer.mask_position?.top !== undefined
        ? `${layer.mask_position.left * zoom}px ${layer.mask_position.top * zoom}px`
        : undefined;
    // 遮罩大小
    const maskSize =
      layer.mask_enabled &&
      layer.mask_position?.width !== undefined &&
      layer.mask_position?.height !== undefined
        ? `${layer.mask_position.width * zoom}px ${layer.mask_position.height * zoom}px`
        : undefined;

    // 透视3D矩阵
    const matrix3d = useMemo(() => {
      if (!layer.perspective_enabled || !layer.perspective_transform) {
        return "";
      }
      return createPerspectiveMatrix3D(
        rect.width * zoom,
        rect.height * zoom,
        layer.perspective_transform,
        zoom,
      );
    }, [layer.perspective_enabled, layer.perspective_transform, rect.width, rect.height, zoom]);

    const width = rect.width * zoom,
      height = rect.height * zoom;

    return (
      <div
        className={styles.CampaignLayer + " absolute! select-none"}
        style={{
          width,
          height,
          left: rect.left * zoom + offsetX,
          top: rect.top * zoom + offsetY,
          transform: `rotate(${rect.angle}deg) ${matrix3d}`,
          opacity: layer.opacity,
          maskPosition,
          maskSize,
          zIndex,
        }}
      >
        {layer.type === "print" ? (
          /* 打印区域 */
          <ArtworkReference
            id={`artwork_${layer.artwork_id || artworkId}${!layer.artwork_id || layer.artwork_id === artworkId ? idSuffix || "" : ""}`}
          >
            <svg width={width} height={height}>
              <use
                // 1.缺少 artwork_id 字段时，使用传入的 artworkId
                // 2.一般有后缀的是用于图片重新定位，只需要主artwork加后缀就行了
                href={`#artwork_${layer.artwork_id || artworkId}${!layer.artwork_id || layer.artwork_id === artworkId ? idSuffix || "" : ""}`}
              />
            </svg>
          </ArtworkReference>
        ) : (
          /* 普通图片 */
          <img
            src={layer.url}
            alt={layer.title}
            style={{ width: "100%", height: "100%", backgroundColor: "unset" }}
          />
        )}
      </div>
    );
  },
);
CampaignLayer.displayName = "CampaignLayer";
