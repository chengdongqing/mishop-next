import { skuSelector } from "@/modules/products/variants";
import type { ProductSku } from "@/types/product";
import { useLocale } from "next-intl";
import type { ProductAttributeTranslations } from "@/types/product";
import { localizedAttributeName, localizedAttributeValue } from "@/modules/products/localization";
import { useSkuSelection } from "sku-lattice/react";

export default function useSkus(
  skus: ProductSku[],
  requestedSkuId?: number,
  requestKey = "",
  translations?: ProductAttributeTranslations | null,
) {
  const locale = useLocale();
  const attributeLabel = (name: string) => localizedAttributeName(name, translations, locale);
  const valueLabel = (name: string, value: string) =>
    localizedAttributeValue(name, value, translations, locale);
  const selection = useSkuSelection(skuSelector, skus, requestedSkuId, requestKey);
  return { ...selection, attributeLabel, valueLabel };
}
