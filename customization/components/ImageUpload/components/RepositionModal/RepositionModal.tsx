import { ArtworkMockup, CampaignMockup } from "@pod/components";
import { RectControl } from "@pod/components/Controls";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { ImageLayerOption } from "@pod/enums/layer";
import { IArtwork, IArtworkLayer, IArtworkLayerTools } from "@pod/types/artwork";
import { ICampaignProductImage } from "@pod/types/campaign";
import { BoundingRect, Size } from "@pod/types/common";
import { calculateRelativePosition } from "@pod/utils/artwork/imageLayerUtils";
import { loadImage } from "@pod/utils/file";
import { useReactive, useSize } from "ahooks";
import { Button, Modal, Row, Space } from "antd";
import { cloneDeep } from "lodash";
import { useEffect, useMemo, useState } from "react";
import Toolbar from "./Toolbar";

interface RepositionModalProps {
  open?: boolean;
  layerId: number;
  livePreview?: boolean;
  onCancel: () => void;
  onChange: (rect: BoundingRect, imageSize: Size | null) => void;
}

const defaultSize = 600;

export function RepositionModal({ open, layerId, onCancel, onChange }: RepositionModalProps) {
  const containerSize = useContainerSize();
  const context = useFormContext();
  const lang = context.langData?.translate;

  // 克隆一份layers
  const layers = useMemo(() => {
    return cloneDeep(context.layers);
  }, [context.layers]);

  const layersRef = useReactive({
    current: layers,
  });
  const layer = useMemo(() => {
    return layersRef.current.find((layer) => layer.id === layerId);
  }, [layersRef.current, layerId]);

  // 初始化位置和大小
  useSetupDimensions(layer);

  // 弹窗宽度
  const modalWidth = useMemo(() => {
    return `calc(${containerSize}px + 24px * 2 + ${context.productImages ? containerSize + 20 : 0}px)`;
  }, [containerSize]);

  // 上传的图片的原始宽高
  const [imageSize, setImageSize] = useState<Size | null>(null);
  useEffect(() => {
    if (!layer?.__uploaded_url) return;

    loadImage(layer.__uploaded_url).then((img) => {
      setImageSize({
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    });
  }, [layer?.__uploaded_url]);

  if (!layer) {
    return null;
  }

  const rect = getRect(layer.tools);

  function handleConfirm() {
    onChange(rect, imageSize);
  }

  const footer = (
    <Space>
      <Button
        size={"middle"}
        onClick={onCancel}
        onTouchEnd={(e) => {
          e.preventDefault();
          onCancel();
        }}
      >
        {lang?.cancel || "Cancel"}
      </Button>
      <Button
        size={"middle"}
        type={"primary"}
        onClick={handleConfirm}
        onTouchEnd={(e) => {
          e.preventDefault();
          handleConfirm();
        }}
      >
        {lang?.ok || "Save"}
      </Button>
    </Space>
  );

  return (
    <Modal
      open={open}
      width={modalWidth}
      closeIcon={false}
      maskClosable={false}
      footer={footer}
      style={{
        paddingBottom: "100px",
      }}
      styles={{
        wrapper: {
          height: "100vh",
          zIndex: 2000,
        },
      }}
    >
      <Row justify={"center"}>
        <LivePreview
          artwork={context.artwork}
          productImageList={context.productImages || null}
          containerSize={containerSize}
        />
        <RepositionEditor
          containerSize={containerSize}
          layers={layers}
          layer={layer}
          rect={rect}
          imageSize={imageSize}
        />
      </Row>
    </Modal>
  );
}

function LivePreview({
  artwork,
  productImageList,
  containerSize,
}: {
  artwork: IArtwork;
  productImageList: ICampaignProductImage[] | null;
  containerSize: number;
}) {
  const productImage = useMemo(() => {
    return (
      productImageList?.find((item) => {
        return item.layers?.some((l) => l.type === "print");
      }) || productImageList?.[0]
    );
  }, [productImageList]);

  // 计算图片大小
  const [size, setSize] = useState<Size | undefined>(undefined);
  const [naturalSize, setNaturalSize] = useState<Size | undefined>(undefined);
  useEffect(() => {
    if (!productImage) return;

    loadImage(productImage.image_url).then((img) => {
      const scale = Math.min(containerSize / img.width, containerSize / img.height);

      setSize({
        width: img.width * scale,
        height: img.height * scale,
      });
      setNaturalSize({
        width: img.naturalWidth,
        height: img.naturalHeight,
      });
    });
  }, [productImage, containerSize]);

  return (
    productImage && (
      <>
        <div
          className="flex items-center justify-center bg-[#f8f8f8]"
          style={{
            width: containerSize,
            height: containerSize,
          }}
        >
          <div className="flex items-center justify-center [&_img]:size-full" style={size}>
            <div style={{ overflow: "hidden" }}>
              <img
                alt={""}
                draggable={false}
                src={productImage.image_url}
                style={{ maxWidth: naturalSize?.width }}
              />
              <CampaignMockup
                artwork={artwork}
                images={productImageList || []}
                imageId={productImage.id}
                idSuffix={"_live"}
                containerSize={
                  naturalSize?.width && containerSize > naturalSize.width
                    ? naturalSize
                    : {
                        width: containerSize,
                        height: containerSize,
                      }
                }
              />
            </div>
          </div>
        </div>
        <div className="min-h-5 basis-5 [@media(max-width:767px)]:min-w-full" />
      </>
    )
  );
}

function RepositionEditor({
  containerSize,
  layers,
  layer,
  rect,
  imageSize,
}: {
  containerSize: number;
  layers: IArtworkLayer[];
  layer: IArtworkLayer;
  rect: BoundingRect;
  imageSize: Size | null;
}) {
  const context = useFormContext();
  const artwork = context.artwork;

  const spacing = containerSize >= defaultSize ? 100 : 40;
  const canvasSize = containerSize - spacing;

  // 所有依赖此图层的其他图层
  const dependentLayers = useMemo(() => {
    return layer ? filterDependentLayers(layers, layer) : [];
  }, [layers, layer]);

  const { tools } = layer;

  function updateRect(rect: BoundingRect) {
    tools.__width = rect.width;
    tools.__height = rect.height;
    tools.__left = rect.left;
    tools.__top = rect.top;
    tools.__angle = rect.angle;

    // 同步更新所有依赖图层
    dependentLayers.forEach((item) => {
      handleSharedUploadReposition(item, layer, imageSize);
    });
  }

  /**
   * 初始更新共享图层的位置
   */
  useEffect(() => {
    if (!imageSize || !layer.tools.__width) return;

    dependentLayers.forEach((item) => {
      handleSharedUploadReposition(item, layer, imageSize);
    });

    // 仅为触发更新
    tools.width = tools.width!;
  }, [dependentLayers, imageSize, layer.tools.__width]);

  // 调整后的宽高，适应过宽和过高的打印区域
  const [adjustedSize, setAdjustedSize] = useState(() => ({
    width: canvasSize,
    height: canvasSize,
  }));
  useEffect(() => {
    if (artwork.high > artwork.width) {
      const aspectRatio = artwork.high / artwork.width;
      setAdjustedSize({
        width: canvasSize / aspectRatio,
        height: canvasSize,
      });
    } else if (artwork.high < artwork.width) {
      const aspectRatio = artwork.width / artwork.high;
      setAdjustedSize({
        width: canvasSize,
        height: canvasSize / aspectRatio,
      });
    } else {
      setAdjustedSize({
        width: canvasSize,
        height: canvasSize,
      });
    }
  }, [canvasSize, artwork]);

  // 缩放比例
  const zoom = adjustedSize.width / artwork.width;

  return (
    <div>
      <div
        className="mx-auto overflow-hidden border border-[#d6d6d6]"
        style={{ width: containerSize, height: containerSize }}
      >
        <div
          className="absolute! shadow-[0_0_0_1px_#d6d6d6] [background-image:url(/pod-assets/transparent1.png)]"
          style={{
            ...adjustedSize,
            left: spacing / 2 + (canvasSize - adjustedSize.width) / 2,
            top: spacing / 2 + (canvasSize - adjustedSize.height) / 2,
            overflow: "hidden",
          }}
        >
          <ArtworkMockup {...context} layers={layers} borderedLayerId={layer.id} />

          <RectControl
            rect={rect}
            zoom={zoom}
            showSize={false}
            showDegrees={false}
            preserveAspectRatio
            onChange={updateRect}
          />
        </div>
      </div>

      <Toolbar rect={rect} onChange={updateRect} />
    </div>
  );
}

function getRect(tools: IArtworkLayerTools): BoundingRect {
  return {
    width: tools.__width ?? tools.width,
    height: tools.__height ?? tools.height,
    left: tools.__left ?? tools.left,
    top: tools.__top ?? tools.top,
    angle: tools.__angle ?? tools.angle,
  };
}

export function useSetupDimensions(
  layer: IArtworkLayer | undefined,
  enabled = true,
  onChange?: () => void,
) {
  useEffect(() => {
    if (!layer?.__uploaded_url || layer.tools.__width !== undefined || !enabled) {
      return;
    }

    loadImage(layer.__uploaded_url).then((image) => {
      const { tools } = layer;
      if (layer.tools.__width !== undefined) {
        return;
      }

      const containerRatio = tools.width / tools.height;
      const imageRatio = image.width / image.height;

      // 计算宽高
      const [width, height] =
        imageRatio < containerRatio
          ? [
              tools.__width ?? tools.width,
              ((tools.__width ?? tools.width) / image.width) * image.height,
            ]
          : [
              ((tools.__height ?? tools.height) / image.height) * image.width,
              tools.__height ?? tools.height,
            ];

      tools.__width = width;
      tools.__height = height;
      tools.__left = (tools.__left ?? tools.left) + (tools.width - width) / 2;
      tools.__top = (tools.__top ?? tools.top) + (tools.height - height) / 2;
      tools.__angle ??= tools.angle;

      onChange?.();
    });
  }, [layer?.__uploaded_url]);
}

/**
 * 计算容器大小
 */
function useContainerSize() {
  const [size, setSize] = useState(defaultSize);
  const bodySize = useSize(document.body);

  useEffect(() => {
    if (bodySize) {
      setSize(
        bodySize.width < defaultSize
          ? bodySize.width - 65
          : bodySize.width < defaultSize + 100
            ? bodySize.width - 100
            : defaultSize,
      );
    }
  }, [bodySize]);

  return size;
}

export function filterDependentLayers(layers: IArtworkLayer[], currentLayer: IArtworkLayer) {
  return layers.filter((layer) => {
    const { property } = layer;

    return (
      layer.type === "image" &&
      property.individuation_image?.option === ImageLayerOption.SHARE_LAYER &&
      property.anotherLayer?.layer === currentLayer.layer_id
    );
  });
}

export function handleSharedUploadReposition(
  layer: IArtworkLayer,
  sharedLayer: IArtworkLayer | undefined,
  imageSize: Size | null,
) {
  const { tools } = layer;
  const sharedTools = sharedLayer?.tools;

  if (sharedTools && sharedTools.__width !== undefined && imageSize) {
    const zoom = sharedTools.__width / sharedTools.width;
    const width = tools.width * zoom;
    const height = tools.height * zoom;
    let dx: number;
    let dy: number;

    if (sharedTools.__angle) {
      const { x, y } = calculateRelativePosition(
        {
          left: sharedTools.left,
          top: sharedTools.top,
          width: sharedTools.width,
          height: sharedTools.height,
        },
        {
          left: sharedTools.__left!,
          top: sharedTools.__top!,
          width: sharedTools.__width,
          height: sharedTools.__height!,
        },
        sharedTools.angle,
      );
      dx = x;
      dy = y;
    } else {
      dx = sharedTools.__left! - sharedTools.left;
      dy = sharedTools.__top! - sharedTools.top;
    }

    const left = (dx / sharedTools.__width) * width + tools.left;
    const top =
      (dy / sharedTools.__height!) * (imageSize.height * (width / imageSize.width)) + tools.top;

    Object.assign(layer.tools, {
      __width: width,
      __height: height,
      __left: left,
      __top: top,
      __angle: sharedTools.__angle! - sharedTools.angle,
    });
  }
}
