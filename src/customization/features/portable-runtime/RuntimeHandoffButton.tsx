"use client";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { createPortal } from "react-dom";
import { Button, Alert, Form } from "antd";
import ShopButton from "@/components/ui/button";
import { nativePurchaseCartButtonProps } from "@pod/features/native-product-preview/purchase-action-style";
import { useShopT } from "@/i18n/shop/client";
import { localizeNativeCheckoutError, localizeShopError } from "@/i18n/shop/errors";
import { matchesDisplayedNativePrice } from "@pod/features/native-product-preview/displayed-price";
import { focusFirstInvalidFormField } from "./focus-invalid-field";
import { useLocale } from "next-intl";
import { quoteNativeCustomizationPrice } from "@/services/customization-quote";
import { InlineNativePurchaseContext } from "@pod/features/native-product-preview/InlineNativePurchaseContext";
import { useFrontContext } from "@pod/contexts/front/FrontContext";
import { createCustomizationForm } from "@pod/hooks/front/usePreviewJson";
import { uploadPlacementSchema } from "@pod/contracts/api/native-buyer-upload";
import type { JsonObject } from "@pod/contracts/api/v1";
import type { RuntimeSelection } from "@pod/contracts/api/pod-runtime";

/** Same-origin host preview validation uses the same actual form snapshot, no
 * file download, iframe message or order/production side effect. */
export const NativePreviewValidationContext = createContext<
  ((selection: RuntimeSelection) => Promise<void>) | null
>(null);

export const NativeCheckoutContext = createContext<
  | ((
      selection: RuntimeSelection,
      expectedUnitPrice?: string,
      isCurrent?: () => boolean,
    ) => Promise<void>)
  | null
>(null);

export const RuntimeHandoffContext = createContext<Omit<RuntimeSelection, "designs"> | null>(null);

/** Opt-in local file handoff; only canonical buyer answers, never client image,
 * credentials, price or order JSON. Server validation remains mandatory. */
export function RuntimeHandoffButton({ formReady = true }: { formReady?: boolean } = {}) {
  const binding = useContext(RuntimeHandoffContext);
  const validateNative = useContext(NativePreviewValidationContext);
  const checkoutNative = useContext(NativeCheckoutContext);
  const inline = useContext(InlineNativePurchaseContext);
  const t = useShopT();
  const locale = useLocale();
  const [validated, setValidated] = useState(false);
  const { form, filteredArtworks, filteredGroupsRef, templatesRef, skuId } = useFrontContext();
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const watched = Form.useWatch((values) => values, { form, preserve: true });
  const buildSelection = useCallback((): RuntimeSelection => {
    if (!binding) throw Error("设计尚未加载");
    if ((skuId ?? undefined) !== binding.podSkuId) throw Error("商品规格已变化，请重新打开设计");
    const designs = filteredArtworks.map((artwork) => {
      const template = templatesRef?.current[artwork.id];
      const groups = filteredGroupsRef?.current[artwork.id];
      if (!template || !groups) throw Error("设计尚未加载");
      const answers = createCustomizationForm(groups, artwork).map((note) => {
        const write = note.write as Record<string, unknown> | undefined;
        const value: JsonObject = {};
        if (note.layer_type === "text" || note.layer_type === "paragraph") {
          const text = (write?.valueTextProperty as Record<string, unknown> | undefined)?.text;
          if (typeof text === "string") value.text = text;
          if (write?.fontId === null || typeof write?.fontId === "number")
            value.fontId = write.fontId;
          if (write?.materialId === null || typeof write?.materialId === "number")
            value.materialId = write.materialId;
          if (write?.colorId === null || typeof write?.colorId === "number")
            value.colorId = write.colorId;
          if (typeof write?.color === "string") value.color = write.color;
        } else if (
          note.layer_type === "image" ||
          note.layer_type === "option" ||
          note.layer_type === "color"
        ) {
          if (typeof write?.id === "number") value.id = write.id;
          if (note.layer_type === "image" && typeof write?.uploadId === "string") {
            value.uploadId = write.uploadId;
            if (write.placement !== undefined)
              value.placement = uploadPlacementSchema.parse(write.placement);
          }
          if (note.layer_type === "color" && typeof write?.color === "string")
            value.color = write.color;
        } else throw Error("交接暂不支持该定制字段");
        return { layerId: note.layer_id, layerType: note.layer_type, value };
      });
      return { artworkId: artwork.id, templateId: template.tid, answers };
    });
    return { ...binding, designs };
  }, [binding, skuId, filteredArtworks, templatesRef, filteredGroupsRef]);
  const currentSelection = useRef(buildSelection);
  const alive = useRef(true);
  useLayoutEffect(() => {
    currentSelection.current = buildSelection;
  }, [buildSelection]);
  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
    };
  }, []);
  const { productId, revision, quantity, canBuy, onQuote } = inline ?? {};
  const hostSkuId = inline?.skuId;
  const estimate = inline?.estimate;
  useEffect(() => {
    if (
      !binding ||
      !formReady ||
      !checkoutNative ||
      !canBuy ||
      !productId ||
      !hostSkuId ||
      !revision ||
      !quantity ||
      !onQuote
    ) {
      onQuote?.(null);
      return;
    }
    let active = true;
    onQuote(null);
    const timer = window.setTimeout(async () => {
      try {
        await form.validateFields({ validateOnly: true });
        if (!active) return;
        const result = await quoteNativeCustomizationPrice({
          productId,
          skuId: hostSkuId,
          revision,
          selection: buildSelection(),
          quantity,
        });
        if (active && result.ok) {
          onQuote(result.data);
        }
      } catch {
        /* Incomplete fields have no authoritative quote. */
      }
    }, 280);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    binding,
    formReady,
    checkoutNative,
    canBuy,
    productId,
    hostSkuId,
    revision,
    quantity,
    watched,
    estimate,
    form,
    buildSelection,
    onQuote,
  ]);
  if (!binding || !formReady) return null;
  async function download() {
    if (!binding || busyRef.current) return;
    busyRef.current = true;
    setBusy(true);
    setError("");
    setValidated(false);
    try {
      try {
        await form.validateFields();
      } catch (validationError) {
        const focused = focusFirstInvalidFormField(validationError, form);
        // A visible field already presents its own localized validation error.
        // Only suppress the duplicate summary when that local field was found.
        if (!inline || !focused) {
          setError(
            validationError instanceof Error
              ? inline
                ? localizeNativeCheckoutError(t, validationError.message)
                : localizeShopError(t, validationError.message, locale)
              : t("shop.customFormRequired"),
          );
        }
        return;
      }
      const selection = buildSelection();
      const frozen = JSON.stringify(selection);
      const isCurrent = () => {
        try {
          return alive.current && JSON.stringify(currentSelection.current()) === frozen;
        } catch {
          return false;
        }
      };
      if (checkoutNative) {
        if (inline) {
          const result = await quoteNativeCustomizationPrice({
            productId: inline.productId,
            skuId: inline.skuId,
            revision: inline.revision,
            selection,
            quantity: inline.quantity,
          });
          if (!result.ok) throw Error(result.error);
          inline.onQuote(result.data);
          if (
            !matchesDisplayedNativePrice(result.data.unitPrice, {
              quotedUnit: inline.quote?.unitPrice,
              baseUnit: inline.basePrice,
              estimate: inline.estimate,
            })
          ) {
            setError(t("shop.customPriceChanged"));
            return;
          }
          if (!isCurrent()) throw Error("个性化设计已变化，请重新预览");
          await checkoutNative(selection, result.data.unitPrice, isCurrent);
        } else {
          await checkoutNative(selection, undefined, isCurrent);
        }
        return;
      }
      if (validateNative) {
        await validateNative(selection);
        setValidated(true);
        return;
      }
      const blob = new Blob([JSON.stringify(selection)], {
        type: "application/json",
      });
      const url = URL.createObjectURL(blob);
      try {
        const anchor = document.createElement("a");
        anchor.href = url;
        anchor.download = "pod-selection.json";
        anchor.click();
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    } catch (e) {
      setError(
        e instanceof Error
          ? inline
            ? localizeNativeCheckoutError(t, e.message)
            : localizeShopError(t, e.message, locale)
          : inline
            ? t("shop.nativeCheckoutUnavailable")
            : t("shop.customFormRequired"),
      );
    } finally {
      busyRef.current = false;
      setBusy(false);
    }
  }
  if (inline) {
    if (!inline.actionTarget) return null;
    const unavailable = !inline.canBuy
      ? t("shop.skuOut")
      : !checkoutNative
        ? inline.checkoutReason === "checkout_off"
          ? t("shop.customCheckoutOff")
          : inline.checkoutReason === "publication"
            ? t("shop.customUnavailableMessage")
            : inline.checkoutReason === "design" || inline.checkoutReason === "print_profile"
              ? t("shop.nativeCheckoutPrintUnverified")
              : t("shop.nativeCheckoutUnavailable")
        : "";
    return createPortal(
      <div className="min-w-0" data-native-purchase-action-ready="">
        <ShopButton
          {...nativePurchaseCartButtonProps}
          loading={busy}
          disabled={!checkoutNative || !inline.canBuy}
          onClick={download}
        >
          {t("shop.addCart")}
        </ShopButton>
        {unavailable && (
          <p role="status" className="mt-2 text-sm text-[var(--color-error)]">
            {unavailable}
          </p>
        )}
        {error && (
          <p role="alert" className="mt-2 text-sm text-[var(--color-error)]">
            {error}
          </p>
        )}
      </div>,
      inline.actionTarget,
    );
  }
  return (
    <div className="my-4">
      <Button htmlType="button" loading={busy} onClick={download}>
        {checkoutNative ? "加入购物车" : validateNative ? "验证当前定制" : "导出定制选择（待验证）"}
      </Button>
      <p>
        {checkoutNative
          ? "本地开发测试，仅模拟支付，不会真实扣款。"
          : validateNative
            ? "仅验证当前预览，不创建订单或打印文件。"
            : "仅保存本地定制选择文件；不能加购、生成订单或支付。"}
      </p>
      {validated && <Alert type="success" title="上一次定制验证通过；修改后请重新验证。" />}
      {error && <Alert type="error" title={error} />}
    </div>
  );
}
