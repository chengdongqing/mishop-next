"use client";
import { validateNativePreviewAction } from "@/services/customization-preview";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import NativeMockup from "./NativeMockup";
import { NativeArtworkRasterContext, type NativeArtworkRaster } from "./NativeArtworkRasterBridge";
import { renderNativeMockupImage } from "@/modules/customization/native-mockup-raster";
import { useRouter } from "next/navigation";
import { useCart } from "@/contexts/cart-context";
import { addNativeCustomizedToCart } from "@/services/cart";
import { Alert, App, ConfigProvider, Button, Drawer, Modal, Spin } from "antd";
import "@ant-design/v5-patch-for-react-19";
import { legacyCampaign } from "@pod/services/canonical-adapters";
import { NotificationBridge } from "@pod/utils/notification";
import {
  NativePreviewValidationContext,
  NativeCheckoutContext,
  RuntimeHandoffContext,
} from "@pod/features/portable-runtime/RuntimeHandoffButton";
import type { RuntimeSelection } from "@pod/contracts/api/pod-runtime";
import type { RichNativeClientData } from "@/modules/customization/native-preview-rich";

const PodFront = dynamic(() => import("@pod/features/(front)"), {
  ssr: false,
  loading: () => <p role="status">加载原生设计预览…</p>,
});
/** Actual native buyer form and SVG engine inside the host product page.
 * No iframe, external app, session exchange, mock merchant product, or purchase. */
export default function NativeProductPreview({
  data,
  skuId,
  attributeRevision,
  checkout = false,
}: {
  data: RichNativeClientData;
  skuId: number;
  attributeRevision?: number;
  checkout?: boolean;
}) {
  const router = useRouter();
  const { reloadCart } = useCart();
  async function addToCart(selection: RuntimeSelection) {
    const result = await addNativeCustomizedToCart({
      productId: data.product.id,
      skuId,
      revision: data.designRevision,
      attributeRevision,
      selection,
      quantity: 1,
    });
    if (!result.ok) throw Error(result.error);
    await reloadCart().catch(() => {});
    router.push("/cart");
  }
  const native = useMemo(() => legacyCampaign(data.campaign), [data.campaign]);
  const [ready, setReady] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(data.display?.formMode === "drawer");
  const [mockupOpen, setMockupOpen] = useState(false);
  const [mockupBusy, setMockupBusy] = useState(false),
    [mockupError, setMockupError] = useState("");
  const [mockupExports, setMockupExports] = useState<{ id: number; name: string; url: string }[]>(
    [],
  );
  const rasterRef = useRef<NativeArtworkRaster | null>(null),
    generation = useRef(0),
    objectUrls = useRef<string[]>([]);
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
        const blob = await renderNativeMockupImage(
          composition,
          raster,
          data.display?.previewQuality ?? 0.8,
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
        setMockupError(e instanceof Error ? e.message : "商品样机预览生成失败");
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
    <section className="space-y-4" aria-label="原生定制预览">
      <p role="status" className="text-sm text-neutral-600">
        {checkout
          ? "隔离测试 · 定制加购仅用于开发验证，不会进行真实支付。"
          : "实时设计预览及商品样机均为示意，非最终印刷效果。尚未开放定制下单、支付或打印文件。"}
      </p>
      {!data.validationAvailable && (
        <p className="text-sm text-neutral-600">
          部分文字选项可实时预览，但尚不能提交验证；请以实际设计为准。
        </p>
      )}
      <ConfigProvider
        theme={{
          token: { colorPrimary: "#be4900" },
          components: { Form: { itemMarginBottom: 16 } },
        }}
      >
        <App>
          <NotificationBridge />
          <NativeCheckoutContext.Provider value={checkout ? addToCart : null}>
            <NativePreviewValidationContext.Provider
              value={data.validationAvailable ? validate : null}
            >
              <NativeArtworkRasterContext.Provider value={rasterRef}>
                <RuntimeHandoffContext.Provider
                  value={
                    data.validationAvailable
                      ? {
                          version: 1,
                          campaignId: data.product.id,
                          podProductId: data.product.id,
                          designRevision: data.designRevision,
                        }
                      : null
                  }
                >
                  {data.display?.formMode === "drawer" ? (
                    <>
                      {" "}
                      <Button type="primary" onClick={() => setDrawerOpen(true)}>
                        开始定制
                      </Button>
                      <Drawer
                        title="商品定制"
                        width={640}
                        open={drawerOpen}
                        forceRender
                        onClose={() => setDrawerOpen(false)}
                      >
                        {ready && <PodFront initialCampaign={native} previewOnly />}
                      </Drawer>
                    </>
                  ) : (
                    ready && <PodFront initialCampaign={native} previewOnly />
                  )}
                  {!!data.mockups?.length && (
                    <section aria-label="商品样机" className="grid gap-4 sm:grid-cols-2">
                      {mockupList()}
                    </section>
                  )}
                  {!!data.mockups?.length && data.display?.previewButton && (
                    <Button onClick={() => void showMockups()}>商品样机预览</Button>
                  )}
                  {!!data.mockups?.length && data.display?.mobilePreview && (
                    <Button
                      className="fixed end-4 bottom-6 z-30 md:hidden"
                      onClick={() => void showMockups()}
                    >
                      实时预览
                    </Button>
                  )}
                  <Modal
                    title="商品样机预览"
                    open={mockupOpen}
                    footer={null}
                    onCancel={closeMockups}
                    width={760}
                  >
                    {mockupError && <Alert type="error" message={mockupError} />}
                    {mockupBusy && <Spin spinning />}
                    {mockupExports.map((item) => (
                      <figure key={item.id}>
                        <img
                          src={item.url}
                          alt={item.name}
                          style={{ width: "100%", height: "auto" }}
                        />
                        <figcaption>{item.name} · WebP</figcaption>
                      </figure>
                    ))}
                  </Modal>
                </RuntimeHandoffContext.Provider>
              </NativeArtworkRasterContext.Provider>
            </NativePreviewValidationContext.Provider>
          </NativeCheckoutContext.Provider>
        </App>
      </ConfigProvider>
    </section>
  );
}
