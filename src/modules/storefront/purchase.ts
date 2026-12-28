import "server-only";
import { getDatabase } from "@/infrastructure/database";
import { coalescedFlashOffers } from "@/modules/flash-sale/public-cache";
import { readFlashOffers } from "@/modules/flash-sale/read";
import { readProductPurchaseOptions } from "@/modules/products/purchase";
import { findProductDetails } from "@/modules/products/read";

export async function readStorefrontPurchase(id: number, { includeFlash = false } = {}) {
  if (!Number.isSafeInteger(id) || id < 1) return null;
  const product = await findProductDetails(String(id));
  if (!product) return null;
  const [options, flashOffers] = await Promise.all([
    readProductPurchaseOptions(product.id),
    includeFlash
      ? coalescedFlashOffers("product:" + product.id, () =>
          readFlashOffers(getDatabase(), { productId: product.id }),
        )
      : undefined,
  ]);
  return { product, ...options, ...(flashOffers === undefined ? {} : { flashOffers }) };
}
