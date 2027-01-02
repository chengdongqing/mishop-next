"use client";
import { ArtworkReference } from "@pod/components/ArtworkCanvas/ArtworkReference";
import {
  NativeBuyerUploadContext,
  buyerUploadLabels,
  type NativeBuyerImageRequest,
} from "./NativeBuyerUploadContext";

import { validateNativePreviewAction } from "@/services/customization-preview";

import { createPortal } from "react-dom";
import ShopButton from "@/components/ui/button";
import NativePurchaseDrawer from "./NativePurchaseDrawer";
import NativePersonalizationSkeleton, {
  NativePurchaseActionSkeleton,
} from "./NativePersonalizationSkeleton";
import NativePreviewImages from "./NativePreviewImages";
import { registerParticlePreviewCapture } from "@/components/graphics/particle-assembly/preview-capture";
import NativePurchaseActions from "./NativePurchaseActions";
import { nativePurchaseButtonProps, nativePurchaseCartButtonProps } from "./purchase-action-style";
import { useLocale } from "next-intl";
import { parseLocale, localeDirection } from "@/i18n/locales";
import { useResolvedAdminAppearance } from "@/modules/admin/appearance/store";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import NativeMockup from "./NativeMockup";
import { NativeRepositionMockupContext } from "./NativeRepositionMockupContext";
import { NativeArtworkRasterContext, type NativeArtworkRaster } from "./NativeArtworkRasterBridge";
import { captureEffectPreview } from "./captureEffectPreview";
import {
  renderNativeMockupPreview,
  renderNativeMockupImage,
  mockupPreviewDisplayWidth,
  MOCKUP_PREVIEW_MODAL_WIDTH,
} from "@/modules/customization/native-mockup-raster";
import { useRouter } from "next/navigation";
import Decimal from "decimal.js";
import { useShopT, useShopFormats } from "@/i18n/shop/client";
import { localizeBuyerUploadError } from "@/i18n/shop/errors";
import { useCart } from "@/contexts/cart-context";
import { addNativeCustomizedToCart } from "@/services/cart";
import { addGuestNativeCustomizedToCart } from "@/services/guest-customization-cart";
import { useUserInfoStatus } from "@/contexts/user-info-context";
import { Alert, App, ConfigProvider, Button, Drawer, Modal } from "antd";
import { artworkEditorTheme, darkArtworkEditorTheme } from "@pod/features/standalone/admin-theme";
import { legacyCampaign } from "@pod/services/canonical-adapters";
import { NotificationBridge } from "@pod/utils/notification";
import {
  NativePreviewValidationContext,
  NativeCheckoutContext,
  RuntimeHandoffContext,
} from "@pod/features/portable-runtime/RuntimeHandoffButton";
import type { RuntimeSelection } from "@pod/contracts/api/pod-runtime";
import {
  InlineNativePurchaseContext,
  type InlineNativePurchase,
} from "./InlineNativePurchaseContext";
import type { RichNativeClientData } from "@/modules/customization/native-preview-rich";

const PodFront = dynamic(() => import("@pod/features/(front)"), {
  ssr: false,
  loading: () => <NativePersonalizationSkeleton />,
});
/** Actual native buyer form and SVG engine inside the host product page.
 * No iframe, external app, session exchange, mock merchant product, or purchase. */
export default function NativeProductPreview({
  data,
  skuId,
  attributeRevision,
  checkout = false,
  inline,
}: {
  data: RichNativeClientData;
  skuId: number;
  attributeRevision?: number;
  checkout?: boolean;
  inline?: InlineNativePurchase;
}) {
  const router = useRouter();
  const t = useShopT();
  const { price } = useShopFormats();
  const direction = localeDirection(parseLocale(useLocale()));
  const dark = useResolvedAdminAppearance() === "dark";
  const { reloadCart, addGuestCustomization } = useCart();
  const status = useUserInfoStatus();
  const pendingUploads = useRef(new Set<symbol>());
  const uploadContext = useMemo(
    () => ({
      pending: pendingUploads.current,
      // The storefront locale, not the designer's language pack, owns
      // the customer-facing upload controls.
      labels: buyerUploadLabels(t),
      upload: async (request: NativeBuyerImageRequest) => {
        const form = new FormData();
        for (const [key, value] of Object.entries({
          productId: data.product.id,
          skuId,
          revision: data.revision,
          designRevision: data.designRevision,
          artworkId: request.artworkId,
          templateId: request.templateId,
          layerId: request.layerId,
        }))
          form.set(key, String(value));
        form.set("file", request.file);
        if (request.crop) form.set("crop", JSON.stringify(request.crop));
        // A Server Action writing the first guest cookie invalidates the Next
        // Router Cache and can re-render the active personalization form mid-upload.
        // A same-origin upload endpoint sets the cookie without a navigation/RSC update.
        const result = await fetch("/api/customization/buyer-uploads", {
          method: "POST",
          body: form,
          credentials: "same-origin",
          cache: "no-store",
        })
          .then(
            (response) =>
              response.json() as Promise<
                | { ok: true; data: { uploadId: string; previewUrl: string } }
                | { ok: false; error: string }
              >,
          )
          .catch(() => ({ ok: false as const, error: "upload_storage" }));
        if (!result.ok) throw Error(localizeBuyerUploadError(t, result.error));
        return result.data;
      },
    }),
    [data.product.id, data.revision, data.designRevision, skuId, t],
  );

  const binding = useMemo(
    () =>
      data.validationAvailable
        ? {
            version: 1 as const,
            campaignId: data.product.id,
            podProductId: data.product.id,
            designRevision: data.designRevision,
          }
        : null,
    [data.validationAvailable, data.product.id, data.designRevision],
  );
  const native = useMemo(() => legacyCampaign(data.campaign), [data.campaign]);
  const [ready, setReady] = useState(false);
  const drawerMode = !!inline && data.display?.formMode === "drawer";
  const [drawerOpen, setDrawerOpen] = useState(!inline && data.display?.formMode === "drawer");
  const [purchaseActionTarget, setPurchaseActionTarget] = useState<HTMLDivElement | null>(null);
  const [drawerPreviewIndex, setDrawerPreviewIndex] = useState(0);
  const inlineContext = inline ? { ...inline, actionTarget: purchaseActionTarget } : inline;
  const [mockupOpen, setMockupOpen] = useState(false);
  const [livePreviewOpen, setLivePreviewOpen] = useState(false);
  const [mockupBusy, setMockupBusy] = useState(false),
    [mockupError, setMockupError] = useState("");
  const [mockupExports, setMockupExports] = useState<{ id: number; name: string; url: string }[]>(
    [],
  );
  const rasterRef = useRef<NativeArtworkRaster | null>(null),
    generation = useRef(0),
    objectUrls = useRef<string[]>([]);
  useEffect(
    () =>
      registerParticlePreviewCapture(async (mockupId) => {
        const composition = data.mockups?.find((item) => item.id === mockupId);
        const raster = rasterRef.current;
        if (!composition || !raster) throw Error("Mockup sample unavailable");
        return renderNativeMockupImage(composition, raster, 1, 152, undefined, "image/png");
      }),
    [data.mockups],
  );
  function clearUrls() {
    for (const url of objectUrls.current) URL.revokeObjectURL(url);
    objectUrls.current = [];
  }
  function closeMockups() {
    generation.current++;
    clearUrls();
    setMockupExports([]);
    setMockupOpen(false);
    setMockupBusy(false);
  }
  async function showMockups() {
    const sequence = ++generation.current;
    clearUrls();
    setMockupExports([]);
    setMockupError("");
    setMockupOpen(true);
    setMockupBusy(true);
    try {
      const raster = rasterRef.current;
      if (!raster) throw Error("设计预览尚未就绪，请重试");
      for (const composition of data.mockups ?? []) {
        const previewWidth = mockupPreviewDisplayWidth(window.innerWidth);
        const blob = await renderNativeMockupPreview(
          composition,
          raster,
          previewWidth,
          window.devicePixelRatio || 1,
        );
        if (sequence !== generation.current) return;
        const url = URL.createObjectURL(blob);
        objectUrls.current.push(url);
        setMockupExports((previous) => [
          ...previous,
          { id: composition.id, name: composition.name, url },
        ]);
      }
    } catch (e) {
      if (sequence === generation.current)
        setMockupError(e instanceof Error ? e.message : "商品预览生成失败");
    } finally {
      if (sequence === generation.current) setMockupBusy(false);
    }
  }
  useEffect(
    () => () => {
      generation.current++;
      for (const url of objectUrls.current) URL.revokeObjectURL(url);
      objectUrls.current = [];
    },
    [],
  );
  const mockupList = () =>
    data.mockups?.map((composition) => (
      <NativeMockup key={composition.id} composition={composition} skuId={skuId} />
    ));
  const drawerPreviews = data.mockups?.length
    ? data.mockups.map((composition) => ({
        id: "mockup-" + composition.id,
        label: composition.name,
        aspect: composition.width / composition.height,
        main: <NativeMockup composition={composition} skuId={skuId} showCaption={false} />,
        thumb: (
          <NativeMockup composition={composition} skuId={skuId} showCaption={false} thumbnail />
        ),
      }))
    : (data.campaign.products[0]?.printAreas ?? []).flatMap((area) => {
        const art = area.artwork;
        if (!art || !art.width || !art.height) return [];
        const preview = (
          <ArtworkReference
            id={`artwork_${art.id}`}
            label={art.name}
            style={{ height: "auto", aspectRatio: art.width / art.height }}
          >
            <svg
              role="img"
              aria-label={art.name}
              viewBox={`0 0 ${art.width} ${art.height}`}
              className="w-full"
            >
              <use href={`#artwork_${art.id}`} width={art.width} height={art.height} />
            </svg>
          </ArtworkReference>
        );
        return [
          {
            id: "art-" + art.id,
            label: art.name,
            aspect: art.width / art.height,
            main: <figure>{preview}</figure>,
            thumb: preview,
          },
        ];
      });
  const drawerPreview = drawerPreviews[drawerPreviewIndex] ?? drawerPreviews[0];
  const drawerSelection = useRef<string | undefined>(drawerPreview?.id);
  useEffect(() => {
    drawerSelection.current = drawerPreview?.id;
  }, [drawerPreview?.id]);
  const addToCart = useCallback(
    async (selection: RuntimeSelection, expectedUnitPrice?: string, isCurrent?: () => boolean) => {
      if (pendingUploads.current.size) throw Error("请等待图片上传完成");
      if (isCurrent && !isCurrent()) throw Error("个性化设计已变化，请重新预览");
      const raster = rasterRef.current;
      if (!raster) throw Error("个性化效果图生成失败，请重新预览");
      const mockups = (data.mockups ?? []).filter(
        (m) => !m.skuIds.length || m.skuIds.includes(skuId),
      );
      const selected = drawerMode ? drawerSelection.current : inline?.getPreviewSelection?.();
      const id = selected?.match(/^mockup[:-](\d+)$/)?.[1];
      const composition = mockups.find((m) => m.id === Number(id)) ?? mockups[0];
      const artwork = selected?.match(/^art(?:work)?-(\d+)$/)?.[1];
      const artworkId =
        selection.designs.find((design) => design.artworkId === Number(artwork))?.artworkId ??
        selection.designs[0]?.artworkId;
      let image: Blob;
      try {
        image = await captureEffectPreview(raster, composition, artworkId ?? 0);
        if (!image.size) throw Error("Empty artwork preview");
      } catch {
        throw Error("个性化效果图生成失败，请重新预览");
      }
      if (pendingUploads.current.size || (isCurrent && !isCurrent()))
        throw Error("个性化设计已变化，请重新预览");
      const form = new FormData();
      form.set("effect", image, "effect-preview.webp");
      if (status === "pending") throw Error("购物车身份尚未确认，请稍候");
      const request = {
        productId: data.product.id,
        skuId,
        revision: data.designRevision,
        attributeRevision,
        selection,
        quantity: inline?.quantity ?? 1,
        ...(expectedUnitPrice === undefined ? {} : { expectedUnitPrice }),
      };
      if (status === "guest") {
        const result = await addGuestNativeCustomizedToCart(request, form);
        if (!result.ok) throw Error(result.error);
        await addGuestCustomization(result.data);
      } else {
        const result = await addNativeCustomizedToCart(request, form);
        if (!result.ok) throw Error(result.error);
        await reloadCart().catch(() => {});
      }
      router.push("/cart");
    },
    [
      data.product.id,
      data.designRevision,
      data.mockups,
      skuId,
      attributeRevision,
      inline?.quantity,
      inline?.getPreviewSelection,
      drawerMode,
      reloadCart,
      addGuestCustomization,
      status,
      router,
    ],
  );

  const previewButton = !!drawerPreviews.length && (
    <ShopButton
      outlined
      {...nativePurchaseButtonProps}
      onClick={() => (data.mockups?.length ? void showMockups() : setLivePreviewOpen(true))}
    >
      {t("shop.preview")}
    </ShopButton>
  );
  const purchaseActions = (
    <NativePurchaseActions
      preview={previewButton}
      favorite={inline?.favorite}
      actionRef={setPurchaseActionTarget}
      fallback={
        binding ? (
          <NativePurchaseActionSkeleton label={t("shop.livePurchaseLoading")} compact />
        ) : (
          <ShopButton disabled {...nativePurchaseCartButtonProps}>
            {t("shop.addCart")}
          </ShopButton>
        )
      }
    />
  );
  useEffect(() => {
    // Never permit the reusable buyer widget to submit cart. Restore existing
    // host handlers after unmount if they have not been replaced elsewhere.
    const previous = window.requestAddToCart;
    const blocked: NonNullable<Window["requestAddToCart"]> = (callbacks) => callbacks?.onFail();
    window.requestAddToCart = blocked;
    setReady(true);
    return () => {
      if (window.requestAddToCart === blocked) {
        if (previous) window.requestAddToCart = previous;
        else delete window.requestAddToCart;
      }
    };
  }, []);
  async function validate(selection: RuntimeSelection) {
    if (pendingUploads.current.size) throw Error("请等待图片上传完成");
    const result = await validateNativePreviewAction(data.product.id, data.revision, {
      skuId,
      selection,
    });
    if (
      result.ok !== true ||
      result.previewOnly !== true ||
      result.checkoutAllowed !== false ||
      result.designRevision !== data.designRevision
    )
      throw Error(("message" in result && result.message) || "定制预览验证失败，请刷新重试");
  }
  return (
    <section
      className={inline && !drawerMode ? "mt-5 space-y-4" : "space-y-4"}
      aria-label="原生定制预览"
    >
      {!inline && (
        <p role="status" className="text-sm text-neutral-600">
          {checkout
            ? t("shop.nativeLocalCheckout")
            : "实时设计预览及商品预览均为示意，非最终印刷效果。尚未开放定制下单、支付或打印文件。"}
        </p>
      )}
      <ConfigProvider
        direction={direction}
        theme={dark ? darkArtworkEditorTheme : artworkEditorTheme}
      >
        <App>
          <NotificationBridge />
          <InlineNativePurchaseContext.Provider value={inlineContext ?? null}>
            <NativeRepositionMockupContext.Provider value={{ mockups: data.mockups ?? [], skuId }}>
              <NativeBuyerUploadContext.Provider value={uploadContext}>
                <NativeCheckoutContext.Provider value={checkout ? addToCart : null}>
                  <NativePreviewValidationContext.Provider
                    value={data.validationAvailable ? validate : null}
                  >
                    <NativeArtworkRasterContext.Provider value={rasterRef}>
                      <RuntimeHandoffContext.Provider value={binding}>
                        {drawerMode ? (
                          <>
                            {inline?.actionTarget &&
                              createPortal(
                                <ShopButton
                                  {...nativePurchaseButtonProps}
                                  data-native-purchase-action-ready=""
                                  onClick={() => setDrawerOpen(true)}
                                >
                                  {t("shop.customize")}
                                </ShopButton>,
                                inline.actionTarget,
                              )}
                            <NativePurchaseDrawer
                              buyerAppearance
                              open={drawerOpen}
                              onClose={() => setDrawerOpen(false)}
                              title={t("shop.customize")}
                              previewAspect={drawerPreview?.aspect}
                              preview={
                                <>
                                  {drawerPreview?.main}
                                  {drawerPreviews.length > 1 && (
                                    <div
                                      data-native-drawer-thumbs
                                      className="flex max-w-full flex-wrap justify-center gap-2"
                                    >
                                      {drawerPreviews.map((item, index) => (
                                        <button
                                          key={item.id}
                                          type="button"
                                          aria-label={item.label}
                                          aria-pressed={index === drawerPreviewIndex}
                                          onClick={() => setDrawerPreviewIndex(index)}
                                          className="grid size-12 place-items-center overflow-hidden rounded border border-[var(--color-border)] bg-white cursor-pointer aria-pressed:border-[var(--action-text)]"
                                        >
                                          {item.thumb}
                                        </button>
                                      ))}
                                    </div>
                                  )}
                                </>
                              }
                              footer={
                                <div className="grid gap-3">
                                  <div className="flex flex-wrap items-center gap-3 justify-between">
                                    <strong className="text-primary shop-price text-2xl">
                                      {t("shop.selectedTotal")}
                                      {price(
                                        inline.quote?.total ??
                                          new Decimal(inline.basePrice)
                                            .add(inline.estimate)
                                            .mul(inline.quantity)
                                            .toFixed(2),
                                        true,
                                      )}
                                    </strong>
                                  </div>
                                  {purchaseActions}
                                </div>
                              }
                            >
                              {ready ? (
                                <PodFront
                                  initialCampaign={native}
                                  previewOnly
                                  previewDirection={direction}
                                />
                              ) : (
                                <NativePersonalizationSkeleton
                                  label={t("shop.livePurchaseLoading")}
                                />
                              )}
                            </NativePurchaseDrawer>
                          </>
                        ) : !inline && data.display?.formMode === "drawer" ? (
                          <>
                            {" "}
                            <Button type="primary" onClick={() => setDrawerOpen(true)}>
                              开始定制
                            </Button>
                            <Drawer
                              title="商品定制"
                              size={640}
                              open={drawerOpen}
                              forceRender
                              onClose={() => setDrawerOpen(false)}
                            >
                              {ready ? (
                                <PodFront
                                  initialCampaign={native}
                                  previewOnly
                                  previewDirection={direction}
                                />
                              ) : (
                                <NativePersonalizationSkeleton
                                  label={t("shop.livePurchaseLoading")}
                                />
                              )}
                            </Drawer>
                          </>
                        ) : ready ? (
                          <>
                            <PodFront
                              initialCampaign={native}
                              previewOnly
                              previewDirection={direction}
                            />
                          </>
                        ) : (
                          <NativePersonalizationSkeleton label={t("shop.livePurchaseLoading")} />
                        )}
                        {inline &&
                          !drawerMode &&
                          inline.actionTarget &&
                          createPortal(purchaseActions, inline.actionTarget)}
                        {!inline && !!data.mockups?.length && (
                          <section aria-label="商品预览" className="grid gap-4 sm:grid-cols-2">
                            {mockupList()}
                          </section>
                        )}
                        {!inline && !!data.mockups?.length && data.display?.previewButton && (
                          <Button onClick={() => void showMockups()}>商品预览</Button>
                        )}
                        {!inline && !!data.mockups?.length && data.display?.mobilePreview && (
                          <Button
                            className="fixed end-4 bottom-6 z-30 md:hidden"
                            onClick={() => void showMockups()}
                          >
                            实时预览
                          </Button>
                        )}
                        {inline && livePreviewOpen && (
                          <Modal
                            title={t("shop.effectPreview")}
                            open
                            footer={null}
                            onCancel={() => setLivePreviewOpen(false)}
                            width={MOCKUP_PREVIEW_MODAL_WIDTH}
                          >
                            <div className="grid gap-4 sm:grid-cols-2">
                              {drawerPreviews.map((scene) => (
                                <div key={scene.id} className="min-w-0">
                                  {scene.main}
                                </div>
                              ))}
                            </div>
                          </Modal>
                        )}
                        <Modal
                          title={inline ? t("shop.effectPreview") : "商品预览"}
                          open={mockupOpen}
                          footer={null}
                          onCancel={closeMockups}
                          width={MOCKUP_PREVIEW_MODAL_WIDTH}
                        >
                          {mockupError && <Alert type="error" title={mockupError} />}
                          <NativePreviewImages
                            scenes={data.mockups ?? []}
                            exports={mockupExports}
                            busy={mockupBusy}
                            loadingLabel={t("shop.effectPreviewLoading")}
                            errorLabel={t("shop.imageUnavailable")}
                            showCaptions={!inline}
                          />
                        </Modal>
                      </RuntimeHandoffContext.Provider>
                    </NativeArtworkRasterContext.Provider>
                  </NativePreviewValidationContext.Provider>
                </NativeCheckoutContext.Provider>
              </NativeBuyerUploadContext.Provider>
            </NativeRepositionMockupContext.Provider>
          </InlineNativePurchaseContext.Provider>
        </App>
      </ConfigProvider>
    </section>
  );
}
