"use client";
import { useState } from "react";
import type { Selector, Variant } from "./index";

export function useSkuSelection<T extends Variant & { id: string | number }>(
  { defaultSku, selectVariant, variantOptions }: Selector<T>,
  skus: readonly T[],
  requestedSkuId?: T["id"],
  requestKey = "",
) {
  const [selection, setSelected] = useState<{
    requestKey: string;
    selected?: T["id"];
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
    activeSkus,
    activeSku,
    switchSku,
  };
}
