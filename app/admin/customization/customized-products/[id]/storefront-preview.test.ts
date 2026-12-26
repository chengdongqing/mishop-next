import { expect, it } from "vite-plus/test";
import { storefrontPreviewUrl } from "./storefront-preview";
const saved = { productId: 66, productEnabled: true, revision: 9 };
it("uses the actual storefront route for any created Campaign with a listed associated product", () => {
  // No publication state, draft data, selected template or SKU is passed.
  expect(storefrontPreviewUrl(saved)).toBe("/products/66/buy");
});
it("does not offer a public link for a new Campaign or missing/unlisted product", () => {
  for (const input of [{ revision: 0 }, { productId: 0 }, { productEnabled: false }]) {
    expect(storefrontPreviewUrl({ ...saved, ...input })).toBeUndefined();
  }
});
