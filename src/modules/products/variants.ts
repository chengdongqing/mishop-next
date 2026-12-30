import Decimal from "decimal.js";
import type { ProductSku, SkuAttribute } from "@/types/product";

function comparePrice(a: ProductSku, b: ProductSku) {
  return new Decimal(a.price).cmp(b.price) || a.id - b.id;
}
function compareStock(a: ProductSku, b: ProductSku) {
  return Number(b.stocks > 0) - Number(a.stocks > 0);
}
export function defaultSku(skus: ProductSku[]) {
  return skus.toSorted((a, b) => compareStock(a, b) || comparePrice(a, b))[0];
}
function has(sku: ProductSku, attr: SkuAttribute) {
  return sku.attributes.some((a) => a.name === attr.name && a.value === attr.value);
}
function compatible(skus: ProductSku[], selected: ProductSku, index: number) {
  const fixed = selected.attributes.slice(0, index);
  return skus.filter((s) => fixed.every((a) => has(s, a)));
}
/** Each child axis only exposes combinations that exist under the selected
 * parent axes. Real but sold-out combinations remain visible and selectable. */
export function variantOptions(skus: ProductSku[], selected?: ProductSku) {
  if (!selected) return [];
  return selected.attributes.map(({ name }, index) => {
    const candidates = compatible(skus, selected, index);
    const values = (rows: ProductSku[]) =>
      new Set(rows.flatMap((s) => s.attributes.filter((a) => a.name === name).map((a) => a.value)));
    const available = values(candidates);
    const stocked = values(candidates.filter((s) => s.stocks > 0));
    const children = [...available];
    const allValues = [...values(skus)];
    return {
      name,
      children,
      values: children,
      unavailable: allValues.filter((v) => !available.has(v)),
      soldOut: children.filter((v) => !stocked.has(v)),
    };
  });
}
export function selectVariant(
  skus: ProductSku[],
  selected: ProductSku,
  name: string,
  value: string,
) {
  const index = selected.attributes.findIndex((a) => a.name === name);
  if (index < 0 || selected.attributes[index].value === value) return selected;
  const other = selected.attributes.slice(index + 1);
  const score = (sku: ProductSku) => other.filter((a) => has(sku, a)).length;
  return (
    compatible(skus, selected, index)
      .filter((s) => has(s, { name, value }))
      .sort((a, b) => compareStock(a, b) || score(b) - score(a) || comparePrice(a, b))[0] ??
    selected
  );
}
