import { useRenderer } from "@pod/rendering/engines";
import { ArtworkMockup } from "@pod/components/ArtworkMockup/ArtworkMockup";
import { CampaignMockup } from "@pod/components/CampaignMockup/CampaignMockup";
import { RectControl } from "@pod/components/Controls";
import { useFormContext } from "@pod/contexts/front/FormContext";
import { IArtwork, IArtworkLayer, IArtworkLayerTools } from "@pod/types/artwork";
import { ICampaignProductImage } from "@pod/types/campaign";
import { BoundingRect, Size } from "@pod/types/common";
import { filterDependentLayers } from "./filterDependentLayers";

import { useReactive, useSize } from "ahooks";
import { Button, Modal, Row, Space } from "antd";
import { cloneDeep } from "lodash";
import { useEffect, useMemo, useState } from "react";
import Toolbar from "./Toolbar";
import { useLoadedImage, useSetupDimensions } from "./useSetupDimensions";

interface RepositionModalProps {
  open?: boolean;
  layerId: number;
  livePreview?: boolean;
  onCancel: () => void;
  onChange: (rect: BoundingRect, imageSize: Size | null) => void;
}

const defaultSize = 600;

export function RepositionModal({ open, layerId, onCancel, onChange }: RepositionModalProps) {
  "use no memo"; // Read the reactive draft on every gesture, not its stable proxy identity.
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

  const modalWidth = `calc(${containerSize}px + 24px * 2 + ${context.productImages ? containerSize + 20 : 0}px)`;
  const image = useLoadedImage(layer?.__uploaded_url);
  const imageSize = useMemo(
    () => (image ? { width: image.naturalWidth, height: image.naturalHeight } : null),
    [image],
  );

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
      mask={{ closable: false }}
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
          layers={layersRef.current}
          layer={layer}
          rect={rect}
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

  const image = useLoadedImage(productImage?.image_url);
  const scale = image ? Math.min(containerSize / image.width, containerSize / image.height) : 0;
  const size = image ? { width: image.width * scale, height: image.height * scale } : undefined;
  const naturalSize = image
    ? { width: image.naturalWidth, height: image.naturalHeight }
    : undefined;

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
}: {
  containerSize: number;
  layers: IArtworkLayer[];
  layer: IArtworkLayer;
  rect: BoundingRect;
}) {
  "use no memo"; // Reposition tools change inside the reactive draft.
  const context = useFormContext();
  const artwork = context.artwork;
  const renderer = useRenderer();
  const surfaceControls = renderer.controls === "surface";

  const spacing = containerSize >= defaultSize ? 100 : 40;
  const canvasSize = containerSize - spacing;

  // 所有依赖此图层的其他图层
  const dependentLayers = useMemo(() => {
    return layer ? filterDependentLayers(layers, layer) : [];
  }, [layers, layer]);

  const { tools } = layer;
  // ArtworkMockup memoizes its image layers. Give the moving image and any
  // shared-image dependents new snapshots on each update rather than the same
  // mutated object, so both the SVG scene and Canvas painter receive changes.
  const affected = new Set([layer.id, ...dependentLayers.map((item) => item.id)]);
  const previewLayers = layers.map((item) =>
    affected.has(item.id) ? { ...item, tools: { ...item.tools } } : item,
  );

  function updateRect(rect: BoundingRect) {
    tools.__width = rect.width;
    tools.__height = rect.height;
    tools.__left = rect.left;
    tools.__top = rect.top;
    tools.__angle = rect.angle;
  }

  // Derive the artboard size synchronously; CSS centers it inside the
  // stage instead of manually offsetting a bordered outer box.
  const zoom = Math.min(canvasSize / artwork.width, canvasSize / artwork.high);
  const adjustedSize = { width: artwork.width * zoom, height: artwork.high * zoom };
  const controls = (
    <RectControl
      rect={rect}
      zoom={zoom}
      showSize={false}
      showDegrees={false}
      preserveAspectRatio
      onChange={updateRect}
    />
  );

  return (
    <div>
      <div
        data-reposition-stage=""
        className="relative mx-auto flex items-center justify-center overflow-hidden"
        style={{ width: containerSize, height: containerSize }}
      >
        <div
          data-reposition-artboard=""
          className="relative shrink-0 [background-image:url(/pod-assets/transparent1.png)]"
          style={{
            ...adjustedSize,
            overflow: surfaceControls ? "visible" : "hidden",
          }}
        >
          <ArtworkMockup
            {...context}
            layers={previewLayers}
            borderedLayerId={layer.id}
            idSuffix={surfaceControls ? "_editor" : undefined}
            controls={surfaceControls ? controls : undefined}
          />
          {!surfaceControls && controls}
          {/* The product mockup must read a clean frame, without selection handles
              or the interactive canvas padding. Publish its own shared source. */}
          {renderer.sharedFrame === "raster" && !!context.productImages?.length && (
            <div
              aria-hidden="true"
              className="pointer-events-none absolute size-px overflow-hidden opacity-0"
            >
              <ArtworkMockup {...context} layers={previewLayers} idSuffix="_live" />
            </div>
          )}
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
