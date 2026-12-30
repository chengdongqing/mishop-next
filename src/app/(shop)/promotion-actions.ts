"use server";
import { readPublicFlashOffers, readPublicProductLaunches } from "@/modules/storefront/promotions";
export async function listFlashOffers(skuId?: number, locale?: string) {
  return readPublicFlashOffers(skuId, locale);
}
export async function listProductLaunches(locale?: string) {
  return readPublicProductLaunches(locale);
}
