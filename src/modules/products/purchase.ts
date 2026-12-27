import "server-only";

import { getDatabase } from "@/infrastructure/database";
import { nativeCustomizationStatus } from "@/modules/customization/published-customization";
import { readProductLaunch } from "@/modules/product-launch/read";

/** Live purchase terms for an already resolved, published product. */
export async function readProductPurchaseOptions(productId: number) {
  const [launch, customization] = await Promise.all([
    readProductLaunch(getDatabase(), productId),
    nativeCustomizationStatus(productId).catch(() => ({ required: true, available: false })),
  ]);
  return {
    launch,
    nativeRequired: customization?.required === true,
    nativeAvailable: customization?.available === true,
  };
}
