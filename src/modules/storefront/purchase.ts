import "server-only";
import { getDatabase } from "@/infrastructure/database";
import { coalescedFlashOffers } from "@/modules/flash-sale/public-cache";
import { readFlashOffers } from "@/modules/flash-sale/read";
import { readProductPurchaseOptions } from "@/modules/products/purchase";
import type { Locale } from "@/types/common";
import { findProductDetails } from "@/modules/products/read";

export async function readStorefrontPurchase(
  id: number,
  { includeFlash = false, locale = "zh-CN" }: { includeFlash?: boolean; locale?: Locale } = {},
) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const product = await findProductDetails(String(id), locale);
  if (!product) return null;
  const [options, flashOffers] = await Promise.all([
    readProductPurchaseOptions(product.id),
    includeFlash
      ? coalescedFlashOffers("product:" + product.id + ":" + locale, () =>
          readFlashOffers(getDatabase(), { productId: product.id }, locale),
        )
      : undefined,
  ]);
  return { product, ...options, ...(flashOffers === undefined ? {} : { flashOffers }) };
}
