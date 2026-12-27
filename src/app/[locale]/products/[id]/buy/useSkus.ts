import { useShopT } from "@/i18n/shop/client";
import { defaultSku, selectVariant, variantOptions } from "@/modules/products/variants";
import type { ProductSku } from "@/types/product";
import { useState } from "react";

export default function useSkus(skus: ProductSku[], requestedSkuId?: number, requestKey = "") {
  const t = useShopT();
  const [changes, setChanges] = useState<string[]>([]);
  const notice = changes.length ? t("shop.variantAdjusted", { options: changes.join(", ") }) : "";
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
    const changes = next.attributes
      .filter((a) => a.name !== name && activeSkus[a.name] !== a.value)
      .map((a) => a.name + " " + a.value);
    setChanges(changes);
    setSelected({ requestKey, selected: next.id, manual: true });
  }
  return {
    notice,
    manualSelection,
    categories: variantOptions(skus, activeSku),
    activeSkus,
    activeSku,
    switchSku,
  };
}
