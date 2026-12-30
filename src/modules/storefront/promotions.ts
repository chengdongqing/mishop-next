import "server-only";
import { parseLocale } from "@/i18n/locales";
import { getDatabase } from "@/infrastructure/database";
import { positiveId } from "@/modules/cart/rules";
import { coalescedFlashOffers } from "@/modules/flash-sale/public-cache";
import { readFlashOffers } from "@/modules/flash-sale/read";
import { cachedLaunchCards } from "@/modules/product-launch/read";

export async function readPublicFlashOffers(skuId?: number, locale = "zh-CN") {
  if (skuId !== undefined && !positiveId.safeParse(skuId).success) return [];
  return coalescedFlashOffers((skuId === undefined ? "home" : `sku:${skuId}`) + ":" + locale, () =>
    readFlashOffers(getDatabase(), skuId === undefined ? undefined : { skuId }, locale),
  );
}

export async function readPublicProductLaunches(locale?: string) {
  return cachedLaunchCards(getDatabase(), parseLocale(locale));
}
