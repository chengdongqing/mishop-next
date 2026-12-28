import "server-only";
import { getDatabase } from "@/infrastructure/database";
import { positiveId } from "@/modules/cart/rules";
import { coalescedFlashOffers } from "@/modules/flash-sale/public-cache";
import { readFlashOffers } from "@/modules/flash-sale/read";
import { cachedLaunchCards } from "@/modules/product-launch/read";

export async function readPublicFlashOffers(skuId?: number) {
  if (skuId !== undefined && !positiveId.safeParse(skuId).success) return [];
  return coalescedFlashOffers(skuId === undefined ? "home" : `sku:${skuId}`, () =>
    readFlashOffers(getDatabase(), skuId === undefined ? undefined : { skuId }),
  );
}

export async function readPublicProductLaunches() {
  return cachedLaunchCards(getDatabase());
}
