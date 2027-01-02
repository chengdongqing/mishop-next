import { placementTools } from "@pod/contracts/api/native-buyer-upload";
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
import { useContext, useMemo, type CSSProperties } from "react";
import { personalizationAccent } from "@pod/styles/personalization-theme";
import NativeMockup from "@pod/features/native-product-preview/NativeMockup";
import {
  NativeRepositionMockupContext,
  selectRepositionMockup,
} from "@pod/features/native-product-preview/NativeRepositionMockupContext";
import Toolbar from "./Toolbar";
import { useLoadedImage, useSetupDimensions } from "./useSetupDimensions";

interface RepositionModalProps {
  open?: boolean;
  layerId: number;
  livePreview?: boolean;
  replacementUrl?: string;
  onCancel: () => void;
  onChange: (rect: BoundingRect, imageSize: Size | null) => void;
}

const defaultSize = 600;

export function RepositionModal({
  open,
  layerId,
  replacementUrl,
  onCancel,
  onChange,
}: RepositionModalProps) {
  "use no memo"; // Read the reactive draft on every gesture, not its stable proxy identity.
  const context = useFormContext();
  const lang = context.langData?.translate;
  const nativeContext = useContext(NativeRepositionMockupContext);
  const nativeMockup =
    nativeContext &&
    selectRepositionMockup(
      nativeContext.mockups,
      context.artwork.id,
      nativeContext.skuId,
      nativeContext.preferredId,
    );
  const hasProductPreview = !!nativeMockup || !!context.productImages?.length;
  const bodySize = useSize(document.body);
  const { containerSize, modalWidth, stacked } = repositionLayout(
    bodySize?.width || document.body.clientWidth || 1280,
    hasProductPreview,
  );

  // 克隆一份layers
  const layers = useMemo(() => {
    const draft = cloneDeep(context.layers);
    const target = draft.find((item) => item.id === layerId);
    if (target && replacementUrl) {
      target.url = target.__uploaded_url = replacementUrl;
      Object.assign(target.tools, placementTools());
      for (const dependent of filterDependentLayers(draft, target)) {
        dependent.url = replacementUrl;
        dependent.__image_updated = true;
        Object.assign(dependent.tools, placementTools());
      }
    }
    return draft;
  }, [context.layers, layerId, replacementUrl]);

  const layersRef = useReactive({
    current: layers,
  });
  const layer = useMemo(() => {
    return layersRef.current.find((layer) => layer.id === layerId);
  }, [layersRef.current, layerId]);

  // 初始化位置和大小
  useSetupDimensions(layer);

  const image = useLoadedImage(layer?.__uploaded_url);
  const imageSize = useMemo(
    () => (image ? { width: image.naturalWidth, height: image.naturalHeight } : null),
    [image],
  );

  if (!layer) {
    return null;
  }

  const rect = getRect(layer.tools);

  const waiting = !!replacementUrl && (!imageSize || layer.tools.__width === undefined);
  function handleConfirm() {
    if (waiting) return;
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
        disabled={waiting}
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
      <Row
        justify="center"
        wrap={false}
        style={{
          gap: hasProductPreview ? 20 : 0,
          flexDirection: stacked ? "column" : "row",
          alignItems: stacked ? "center" : "flex-start",
        }}
      >
        {nativeMockup && nativeContext ? (
          <>
            <div
              data-native-reposition-preview=""
              className="flex items-center justify-center"
              style={{ width: containerSize, height: containerSize }}
            >
              <div
                style={{
                  width: Math.min(
                    containerSize,
                    (containerSize * nativeMockup.width) / nativeMockup.height,
                  ),
                }}
              >
                <NativeMockup
                  composition={nativeMockup}
                  skuId={nativeContext.skuId}
                  showCaption={false}
                  draftArtworkId={context.artwork.id}
                />
              </div>
            </div>
          </>
        ) : (
          <LivePreview
            artwork={context.artwork}
            productImageList={context.productImages || null}
            containerSize={containerSize}
          />
        )}
        <RepositionEditor
          containerSize={containerSize}
          layers={layersRef.current}
          layer={layer}
          rect={rect}
          nativePreview={!!nativeMockup}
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
      </>
    )
  );
}

function RepositionEditor({
  containerSize,
  layers,
  layer,
  rect,
  nativePreview,
}: {
  containerSize: number;
  layers: IArtworkLayer[];
  layer: IArtworkLayer;
  rect: BoundingRect;
  nativePreview: boolean;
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

  const artworkSurface = (
    <ArtworkMockup
      {...context}
      layers={previewLayers}
      borderedLayerId={layer.id}
      idSuffix={surfaceControls || nativePreview ? "_editor" : undefined}
      controls={surfaceControls ? controls : undefined}
    />
  );

  return (
    <div>
      <div
        data-reposition-stage=""
        data-editor-viewport=""
        className="relative mx-auto flex items-center justify-center overflow-hidden"
        style={
          {
            width: containerSize,
            height: containerSize,
            "--editor-selection": personalizationAccent,
            "--editor-selection-text": "#fff",
          } as CSSProperties
        }
      >
        <div
          data-reposition-artboard=""
          className="relative shrink-0 [background-image:url(/pod-assets/transparent1.png)]"
          style={adjustedSize}
        >
          {/* Canvas clips artwork in its painter. Only the SVG content needs a CSS clip. */}
          {surfaceControls ? (
            artworkSurface
          ) : (
            <div className="absolute inset-0 overflow-hidden">{artworkSurface}</div>
          )}
          {!surfaceControls && controls}
          {/* The product mockup must read a clean frame, without selection handles
              or the interactive canvas padding. Publish its own shared source. */}
          {(nativePreview ||
            (renderer.sharedFrame === "raster" && !!context.productImages?.length)) && (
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

/** Fit both panes inside the dialog's margins and horizontal padding.
 * Only narrow mobile viewports intentionally stack. */
export function repositionLayout(viewportWidth: number, hasProductPreview: boolean) {
  const padding = 48,
    margin = 40,
    gap = 20;
  const stacked = hasProductPreview && viewportWidth < 768;
  const columns = hasProductPreview && !stacked ? 2 : 1;
  const available = viewportWidth - margin - padding - (columns === 2 ? gap : 0);
  const containerSize = Math.max(100, Math.min(defaultSize, Math.floor(available / columns)));
  return {
    containerSize,
    modalWidth: containerSize * columns + (columns === 2 ? gap : 0) + padding,
    stacked,
  };
}
