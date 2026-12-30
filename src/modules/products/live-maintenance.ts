import type { CatalogInput } from "./maintenance";

type ExistingVariant = Pick<CatalogInput["variants"][number], "name" | "attributes" | "price"> & {
  id: number;
  pictureUrl: string | null;
};
type PublishedCatalog = {
  categoryId: number;
  slug: string | null;
  pictureUrl: string | null;
  variants: readonly ExistingVariant[];
};
export const liveFlashPriceError = "普通售价必须高于已启用的闪购价，请先调整闪购活动";

/** Published listings may be maintained without taking them offline. Keep the
 * storefront purchasable, while the common save transaction protects all
 * persisted SKU IDs and records attribute revisions. */
export function liveCatalogError(before: PublishedCatalog, input: CatalogInput) {
  if (!input.variants.length) return "请先添加可购买的规格";
  const existing = new Map(before.variants.map((row) => [row.id, row]));
  const mainPicture = input.pictureUrl ?? before.pictureUrl;
  if (!mainPicture?.trim()) return "请先补齐商品主图";
  if (
    input.variants.some(
      (row) =>
        !(
          row.pictureUrl === undefined
            ? row.id === undefined
              ? mainPicture
              : existing.get(row.id)?.pictureUrl
            : row.pictureUrl || mainPicture
        )?.trim(),
    )
  )
    return "请先补齐规格图片";
  // A live product can sell out or have stock reduced to zero. The stock
  // requirement applies only when explicitly publishing a product.
  return undefined;
}

export function changedLivePrices(before: PublishedCatalog, input: CatalogInput) {
  const existing = new Map(before.variants.map((row) => [row.id, row.price]));
  return input.variants.flatMap((row) =>
    row.id !== undefined && existing.has(row.id) && row.price !== existing.get(row.id)
      ? [{ id: row.id, price: row.price }]
      : [],
  );
}
