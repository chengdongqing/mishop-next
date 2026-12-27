"use server";
import { nativeCustomizationOffer } from "@/modules/customization/published-customization";
import { validatePreviewSku } from "@/modules/customization/published-preview-access";
import { nativeCheckoutUiMode } from "@/modules/customization/checkout-ui-mode";
import { nativeCheckoutBlockReason } from "@/modules/customization/customization-checkout";

/** Only the current selected, enabled, product-owned variant may load the
 * public, published, SKU-restricted preview. This is request-time, never ISR. */
export async function readNativePurchase(productId: number, skuId: number) {
  if (![productId, skuId].every((id) => Number.isSafeInteger(id) && id > 0)) return null;
  try {
    await validatePreviewSku(productId, skuId);
    const offer = await nativeCustomizationOffer(productId, skuId);
    if (!offer?.available) return null;
    const checkoutReason =
      offer.kind === "native" && (await nativeCheckoutUiMode())
        ? await nativeCheckoutBlockReason(productId, skuId)
        : "checkout_off";
    return {
      offer,
      checkout: checkoutReason === null,
      ...(checkoutReason ? { checkoutReason } : {}),
    };
  } catch {
    return null;
  }
}
