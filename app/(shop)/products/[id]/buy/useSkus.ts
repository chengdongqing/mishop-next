import { defaultSku, selectVariant, variantOptions } from "@/modules/products/variants";
import type { ProductSku } from "@/types/product";
import { useState } from "react";

export default function useSkus(skus: ProductSku[]) {
  const [notice, setNotice] = useState("");
  const [selected, setSelected] = useState<number>();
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
    setNotice(changes.length ? "已自动调整为" + changes.join("、") : "");
    setSelected(next.id);
  }
  return { notice, categories: variantOptions(skus, activeSku), activeSkus, activeSku, switchSku };
}
