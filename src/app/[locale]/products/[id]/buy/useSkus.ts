import { defaultSku, selectVariant, variantOptions } from "@/modules/products/variants";
import type { ProductSku } from "@/types/product";
import { useLocale } from "next-intl";
import type { ProductAttributeTranslations } from "@/types/product";
import { localizedAttributeName, localizedAttributeValue } from "@/modules/products/localization";
import { useState } from "react";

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
  const [selection, setSelected] = useState<{
    requestKey: string;
    selected?: number;
    manual: boolean;
  }>({ requestKey, selected: requestedSkuId, manual: false });
  const selected = selection.requestKey === requestKey ? selection.selected : requestedSkuId;
  const manualSelection = selection.requestKey === requestKey && selection.manual;
  const activeSku = skus.find((s) => s.id === selected) ?? defaultSku(skus);
  const activeSkus = Object.fromEntries(
    (activeSku?.attributes ?? []).map((a) => [a.name, a.value]),
  );
  function switchSku(name: string, value: string) {
    if (!activeSku) return;
    const next = selectVariant(skus, activeSku, name, value);
    setSelected({ requestKey, selected: next.id, manual: true });
  }
  return {
    manualSelection,
    categories: variantOptions(skus, activeSku),
    attributeLabel,
    valueLabel,
    activeSkus,
    activeSku,
    switchSku,
  };
}
