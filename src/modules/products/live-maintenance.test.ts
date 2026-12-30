import { expect, it } from "vite-plus/test";
import { changedLivePrices, liveCatalogError } from "./live-maintenance";
import type { CatalogInput } from "./maintenance";

const sku = {
  id: 8,
  name: "Blue",
  attributes: [{ name: "Color", value: "Blue" }],
  price: "99.00",
  originalPrice: "129.00",
  pictureUrl: "/blue.png",
  stocks: 3,
  limits: null,
};
const baseline = {
  categoryId: 1,
  slug: "phone",
  pictureUrl: "/phone.png",
  variants: [sku],
};
const input: CatalogInput = { ...baseline, name: "Phone", description: null };
it("allows live structural and daily maintenance including sellout", () => {
  const changed = {
    ...input,
    name: "New name",
    description: "New description",
    pictureUrl: "/new.png",
    variants: [{ ...sku, price: "89.00", stocks: 0, pictureUrl: "", limits: 2 }],
  };
  expect(liveCatalogError(baseline, changed)).toBeUndefined();
  expect(changedLivePrices(baseline, changed)).toEqual([{ id: 8, price: "89.00" }]);
  expect(changedLivePrices(baseline, input)).toEqual([]);
  for (const modified of [
    { ...input, categoryId: 2 },
    { ...input, slug: "other" },
    { ...input, variants: [sku, { ...sku, id: undefined }] },
    { ...input, variants: [{ ...sku, name: "Other identity" }] },
    { ...input, variants: [{ ...sku, attributes: [{ name: "Color", value: "Red" }] }] },
  ])
    expect(liveCatalogError(baseline, modified)).toBeUndefined();
  expect(liveCatalogError(baseline, { ...input, variants: [] })).toBe("请先添加可购买的规格");
  expect(
    changedLivePrices(baseline, {
      ...input,
      variants: [{ ...sku, id: undefined, price: "20.00" }, sku],
    }),
  ).toEqual([]);
});
it("does not let live edits remove the required product and actual SKU images", () => {
  expect(liveCatalogError(baseline, { ...input, pictureUrl: "" })).toBe("请先补齐商品主图");
  expect(
    liveCatalogError(baseline, { ...input, variants: [{ ...sku, pictureUrl: "" }] }),
  ).toBeUndefined();
  const missing = { ...baseline, variants: [{ ...sku, pictureUrl: "" }] };
  expect(
    liveCatalogError(missing, { ...input, variants: [{ ...sku, pictureUrl: undefined }] }),
  ).toBe("请先补齐规格图片");
});
