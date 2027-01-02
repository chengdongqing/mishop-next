export interface Variant {
  readonly attributes: readonly { name: string; value: string }[];
  readonly stocks: number;
}

export function createSelector<T extends Variant>(comparePrice: (a: T, b: T) => number) {
  function compareStock(a: T, b: T) {
    return Number(b.stocks > 0) - Number(a.stocks > 0);
  }
  function defaultSku(skus: readonly T[]): T | undefined {
    return skus.toSorted((a, b) => compareStock(a, b) || comparePrice(a, b))[0];
  }
  function has(sku: T, attr: Variant["attributes"][number]) {
    return sku.attributes.some((a) => a.name === attr.name && a.value === attr.value);
  }
  function compatible(skus: readonly T[], selected: T, index: number) {
    const fixed = selected.attributes.slice(0, index);
    return skus.filter((s) => fixed.every((a) => has(s, a)));
  }
  /** Each child axis only exposes combinations that exist under the selected
   * parent axes. Real but sold-out combinations remain visible and selectable. */
  function variantOptions(skus: readonly T[], selected?: T) {
    if (!selected) return [];
    return selected.attributes.map(({ name }, index) => {
      const candidates = compatible(skus, selected, index);
      const values = (rows: readonly T[]) =>
        new Set(
          rows.flatMap((s) => s.attributes.filter((a) => a.name === name).map((a) => a.value)),
        );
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
  function selectVariant(skus: readonly T[], selected: T, name: string, value: string) {
    const index = selected.attributes.findIndex((a) => a.name === name);
    if (index < 0 || selected.attributes[index].value === value) return selected;
    const other = selected.attributes.slice(index + 1);
    const score = (sku: T) => other.filter((a) => has(sku, a)).length;
    return (
      compatible(skus, selected, index)
        .filter((s) => has(s, { name, value }))
        .sort((a, b) => compareStock(a, b) || score(b) - score(a) || comparePrice(a, b))[0] ??
      selected
    );
  }

  return { defaultSku, variantOptions, selectVariant };
}
export type Selector<T extends Variant> = ReturnType<typeof createSelector<T>>;
