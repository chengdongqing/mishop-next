"use server";
import { nativeCustomizationOffer } from "@/modules/customization/public-product";
import { validatePreviewSku } from "@/modules/customization/native-preview-public";
import { nativeCheckoutUiMode } from "@/modules/customization/checkout-ui-readiness";
import { nativeCheckoutReady } from "@/modules/customization/native-checkout-selection";

/** Only the current selected, enabled, product-owned variant may load the
 * public, published, SKU-restricted preview. This is request-time, never ISR. */
export async function readNativePurchase(productId: number, skuId: number) {
  if (![productId, skuId].every((id) => Number.isSafeInteger(id) && id > 0)) return null;
  try {
    await validatePreviewSku(productId, skuId);
    const offer = await nativeCustomizationOffer(productId, skuId);
    if (!offer?.available) return null;
    return {
      offer,
      checkout:
        offer.kind === "native" &&
        Boolean(await nativeCheckoutUiMode()) &&
        (await nativeCheckoutReady(productId, skuId)),
    };
  } catch {
    return null;
  }
}
