"use server";
import { readPublicFlashOffers, readPublicProductLaunches } from "@/modules/storefront/promotions";
export async function listFlashOffers(skuId?: number) {
  return readPublicFlashOffers(skuId);
}
export async function listProductLaunches() {
  return readPublicProductLaunches();
}
