"use server";
import { nativeCheckoutUiMode } from "@/modules/customization/checkout-ui-readiness";
import { nativeCheckoutReady } from "@/modules/customization/native-checkout-selection";
export async function readNativeCheckoutStatus(productId: number, skuId: number) {
  if (
    !Number.isSafeInteger(productId) ||
    productId < 1 ||
    !Number.isSafeInteger(skuId) ||
    skuId < 1
  )
    return false;
  return Boolean(await nativeCheckoutUiMode()) && (await nativeCheckoutReady(productId, skuId));
}
