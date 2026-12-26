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
export const liveStructureError = "上架商品不能修改分类、访问标识或规格身份，请先下架";
export const liveFlashPriceError = "普通售价必须高于已启用的闪购价，请先调整闪购活动";

/** Narrow allowlist for live maintenance. Product/SKU IDs, attributes and
 * category/URL identity remain stable until the explicit unpublish workflow. */
export function liveCatalogError(before: PublishedCatalog, input: CatalogInput) {
  if (
    before.categoryId !== input.categoryId ||
    (input.slug !== undefined && before.slug !== input.slug) ||
    before.variants.length !== input.variants.length ||
    before.variants.some((old, index) => {
      const next = input.variants[index];
      return (
        next.id !== old.id ||
        next.name !== old.name ||
        JSON.stringify(next.attributes.map(({ name, value }) => [name, value])) !==
          JSON.stringify(old.attributes.map(({ name, value }) => [name, value]))
      );
    })
  )
    return liveStructureError;

  const mainPicture = input.pictureUrl ?? before.pictureUrl;
  if (!mainPicture?.trim()) return "请先补齐商品主图";
  if (
    input.variants.some(
      (row, index) =>
        !(
          row.pictureUrl === undefined
            ? before.variants[index].pictureUrl
            : row.pictureUrl || mainPicture
        )?.trim(),
    )
  )
    return "请先补齐规格图片";
  // A live product can sell out or have stock reduced to zero. The stock
  // requirement belongs to the original explicit publication workflow only.
  return undefined;
}

export function changedLivePrices(before: PublishedCatalog, input: CatalogInput) {
  return input.variants.flatMap((row, index) =>
    row.id !== undefined && row.price !== before.variants[index]?.price
      ? [{ id: row.id, price: row.price }]
      : [],
  );
}
