import Decimal from "decimal.js";
import { createSelector } from "sku-lattice";
import type { ProductSku } from "@/types/product";

export const skuSelector = createSelector<ProductSku>(
  (a, b) => new Decimal(a.price).cmp(b.price) || a.id - b.id,
);
export const { defaultSku, selectVariant, variantOptions } = skuSelector;
