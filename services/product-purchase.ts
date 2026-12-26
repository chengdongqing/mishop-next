"use server";
import { getDatabase } from "@/infrastructure/database";
import { readProductLaunch } from "@/modules/product-launch/read";
import { findProductDetails } from "@/modules/products/read";
import { nativeCustomizationStatus } from "@/modules/customization/published-customization";

/** Request-time public purchase data. Never put this result in ISR or a shared cache. */
export async function readPublicPurchase(id: number) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const product = await findProductDetails(String(id));
  if (!product) return null;
  const offer = await nativeCustomizationStatus(id).catch(() => ({
    required: true as const,
    available: false as const,
  }));
  return {
    product,
    launch: await readProductLaunch(getDatabase(), id),
    nativeRequired: offer?.required === true,
    nativeAvailable: offer?.available === true,
  };
}
