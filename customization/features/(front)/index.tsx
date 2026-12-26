import { LayerEmitValues } from "@pod/contexts/front/FormContext";
import { FrontContext } from "@pod/contexts/front/FrontContext";
import {
  useArtworks,
  useComputedStates,
  useExternalData,
  useImageSkuChange,
  usePreviewJson,
} from "@pod/hooks/front";
import { useIsMobile } from "@pod/hooks/useMobile";
import { fetchLanguagePack } from "@pod/services/common";
import { IArtwork, IArtworkLayer, IArtworkTemplate } from "@pod/types/artwork";
import { ICampaign, ICampaignProductImage } from "@pod/types/campaign";
import { IFormGroup } from "@pod/types/preview";
import normalizeProductImages from "@pod/utils/campaign/normalizeProductImages";
import { useEventEmitter, useReactive, useRequest } from "ahooks";
import { Form, Spin } from "antd";
import { useContext, useEffect, useMemo, useRef, useState } from "react";
import { InlineNativePurchaseContext } from "@pod/features/native-product-preview/InlineNativePurchaseContext";
import NativePersonalizationSkeleton from "@pod/features/native-product-preview/NativePersonalizationSkeleton";
import { AdminCampaignPreviewContext } from "@pod/features/native-product-preview/AdminCampaignPreviewContext";
import PodDrawer from "./drawer";
import PodForm from "./pod-form";
import { PreviewButtonInstance } from "./preview-button";
import ThumbnailWindow from "./thumbnail-window";

export default function PodFront({
  initialCampaign,
  previewOnly = false,
  previewDirection,
}: {
  initialCampaign: ICampaign;
  previewOnly?: boolean;
  previewDirection?: "ltr" | "rtl";
}) {
  const {
    productId,
    isPreview: requestedPreview,
    direction: externalDirection,
  } = useExternalData();
  const direction = previewDirection ?? externalDirection;
  const isPreview = !previewOnly && requestedPreview;
  const campaign = initialCampaign;

  const product = useMemo(() => {
    if (campaign) {
      let p =
        productId &&
        campaign?.products.find((p) => {
          return p.product_id === productId;
        });
      if (!p) {
        p = campaign?.products?.[0];
      }
      return p || null;
    }
    return null;
  }, [campaign, productId]);

  const adminCampaign = useContext(AdminCampaignPreviewContext);
  const inlinePurchase = useContext(InlineNativePurchaseContext);
  const [artworks, artworksLoading] = useArtworks(campaign, product, !isPreview, adminCampaign);

  const [currentArtworkId, setCurrentArtworkId] = useState<number | null>(null);
  const [currentTemplateId, setCurrentTemplateId] = useState<number | null>(null);
  const emitter = useEventEmitter<LayerEmitValues>();
  const { currentArtwork: artwork, templates } = useComputedStates(
    artworks,
    currentArtworkId,
    currentTemplateId,
    direction,
    emitter,
  );
  useEffect(() => {
    if (artworks.length) {
      setCurrentArtworkId(artworks[0].id);
    }
  }, [artworks, artworks.length]);
  useEffect(() => {
    if (templates.length) {
      setCurrentTemplateId(templates[0].id);
    }
  }, [templates]);

  const [images, setImages] = useState<ICampaignProductImage[]>([]);
  const [currentImageId, setCurrentImageId] = useState<number | null>(null);

  useEffect(() => {
    if (product?.images?.length) {
      const list = normalizeProductImages(product);
      setImages(list);
      setCurrentImageId(list[0].id);
    }
  }, [product]);

  const currentImage = useMemo(() => {
    if (!images.length || !currentImageId) {
      return null;
    }

    return (
      images.find((item) => {
        return item.id === currentImageId;
      }) || null
    );
  }, [images, currentImageId]);

  /**
   * 是否有sku和模板关联
   * 如果有将不显示切换模板的选项，直接在切换sku时切换模板
   */
  const hasSkuTemplateConnection = useMemo(() => {
    const connections = product?.template_sku_connection;
    if (connections?.length && artworks.length <= 1) {
      return connections.some((item) => item.skus.length);
    }
    return false;
  }, [product?.template_sku_connection, artworks.length]);

  const { data: langData } = useRequest(
    async () => {
      const res = await fetchLanguagePack();
      return res.data;
    },
    { ready: !previewOnly },
  );

  const [form] = Form.useForm();

  const { skuId, unavailable, restoreImageIfNeed } = useImageSkuChange({
    campaign,
    artwork,
    images,
    currentImage,
    setCurrentImageId,
  });

  const layersRef = useRef<Record<number, IArtworkLayer[]>>({});
  const formGroupsRef = useRef<Record<number, IFormGroup[]>>({});
  const filteredGroupsRef = useRef<Record<number, IFormGroup[]>>({});
  const templatesRef = useRef<Record<number, IArtworkTemplate>>({});
  const customizeFees = useReactive<Record<number, number>>({});
  const additionalProductFees = useReactive<Record<number, number>>({});
  const filteredArtworksRef = useRef<IArtwork[]>([]);

  const createPreviewJson = usePreviewJson({
    previewOnly,
    campaign,
    form,
    images,
    skuId,
    artworks,
    filteredArtworks: filteredArtworksRef.current,
    productImage: currentImage,
    layersRef: layersRef.current,
    formGroupsRef: formGroupsRef.current,
    filteredGroupsRef: filteredGroupsRef.current,
    templatesRef: templatesRef.current,
  });

  const artworkSkuConnections = useMemo(() => {
    return (
      product?.print.reduce<Record<number, number[]>>((acc, curr) => {
        if (Array.isArray(curr.sku_ids)) {
          acc[curr.template_id] = curr.sku_ids;
        }
        return acc;
      }, {}) || {}
    );
  }, [product]);

  const filteredArtworks = useMemo(() => {
    if (!skuId || !product?.artwork_sku_connection) {
      return artworks;
    }

    return artworks.filter((artwork) => {
      const connections = artworkSkuConnections[artwork.id];
      return !connections?.length || connections.includes(skuId);
    });
  }, [artworks, artworkSkuConnections, skuId, product?.artwork_sku_connection]);

  filteredArtworksRef.current = filteredArtworks;

  useEffect(() => {
    if (skuId && product && !artworksLoading) {
      if (!filteredArtworks.length) {
        // 没有设计时判断是不是当前sku本身就没有关联设计
        const skuIds = Object.values(artworkSkuConnections).flat();
        if (skuIds.includes(skuId)) {
          return;
        }
      }

      window.onPodOverLoading?.();
    }
  }, [filteredArtworks, skuId, artworksLoading, artworkSkuConnections, product]);

  // 是否显示打印区域
  const hasPrintArea = currentImage?.layers?.some((item) => item.type === "print");
  const previewButtonRef = useRef<PreviewButtonInstance | null>(null);
  const isMobile = useIsMobile();

  // 是否显示预览悬浮窗
  const showPreviewWindow = !!(
    isMobile &&
    campaign?.thumbnail_preview_enabled === 1 &&
    currentImageId &&
    currentImage &&
    hasPrintArea
  );

  // 是否显示预览按钮
  const showPreviewBtn = useMemo(() => {
    const artworkIds =
      currentImage?.layers
        ?.filter((item) => item.type === "print")
        .map((item) => item.artwork_id) || [];
    // 在有打印区域的情况下，还要判断当前对应的设计是否被过滤
    if (artworkIds.length) {
      if (
        filteredArtworks.every((item) => {
          return !artworkIds.includes(item.id);
        })
      ) {
        return false;
      }
    }

    return !!artworkIds.length && campaign?.has_preview_btn !== 0;
  }, [currentImage, campaign?.has_preview_btn, filteredArtworks]);

  const openByDrawer = !previewOnly && campaign?.open_by_drawer === 1;

  // 共享数据给父页面，用于判断是否显示POD表单
  useEffect(() => {
    window.pod_hasPreviewBtn = showPreviewBtn;
    window.pod_templateLength = filteredArtworks.length ? templates.length : 0;
    window.pod_openByDrawer = openByDrawer;

    window.onFormVisibleChange?.();
  }, [templates.length, showPreviewBtn, filteredArtworks, openByDrawer]);

  const loading = artworksLoading;
  if (inlinePurchase && loading) return <NativePersonalizationSkeleton />;

  return (
    <div
      style={
        loading
          ? {
              padding: "30px",
              textAlign: "center",
            }
          : undefined
      }
    >
      <Spin spinning={loading}>
        {!!campaign && (
          <FrontContext
            previewOnly={previewOnly}
            campaign={campaign}
            product={product}
            artworks={artworks}
            layersRef={layersRef}
            templatesRef={templatesRef}
            formGroupsRef={formGroupsRef}
            filteredGroupsRef={filteredGroupsRef}
            customizeFees={customizeFees}
            additionalProductFees={additionalProductFees}
            filteredArtworksRef={filteredArtworksRef}
            filteredArtworks={filteredArtworks}
            langData={langData}
            form={form}
            direction={direction}
            images={images}
            currentImage={currentImage}
            currentImageId={currentImageId}
            setCurrentImageId={setCurrentImageId}
            hasSkuTemplateConnection={hasSkuTemplateConnection}
            skuId={skuId}
            unavailable={unavailable}
            showPreviewBtn={showPreviewBtn}
            createPreviewJson={createPreviewJson}
            previewButtonRef={previewButtonRef}
            restoreImageIfNeed={restoreImageIfNeed}
            openByDrawer={openByDrawer}
            showPreviewWindow={showPreviewWindow}
            artwork={artwork}
          >
            {openByDrawer ? (
              <PodDrawer />
            ) : (
              <>
                <PodForm />
                {/* 悬浮小窗 */}
                {showPreviewWindow && (
                  <ThumbnailWindow
                    currentImage={currentImage}
                    imageId={currentImageId}
                    artwork={artwork}
                    images={images}
                    onClick={() => {
                      previewButtonRef.current?.preview();
                    }}
                  />
                )}
              </>
            )}
          </FrontContext>
        )}
      </Spin>
    </div>
  );
}
