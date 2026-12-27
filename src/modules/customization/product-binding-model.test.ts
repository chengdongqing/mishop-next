import { expect, it } from "vite-plus/test";
import { maxProductDesigns, saveProductCustomizationSchema } from "./product-binding-model";
it("preserves the ordered selection of multiple designs for a host product only", () => {
  expect(
    saveProductCustomizationSchema.parse({ productId: 20, revision: 3, artworkIds: [17, 2, 31] }),
  ).toEqual({ productId: 20, revision: 3, artworkIds: [17, 2, 31] });
  expect(
    saveProductCustomizationSchema.safeParse({ productId: 20, revision: 3, artworkIds: [] })
      .success,
  ).toBe(true);
});
it("rejects duplicate, invalid, excessive or injected commerce/price fields", () => {
  const base = { productId: 20, revision: 3, artworkIds: [17, 2] };
  for (const raw of [
    { ...base, artworkIds: [2, 2] },
    { ...base, productId: 0 },
    { ...base, revision: -1 },
    { ...base, artworkIds: [0] },
    { ...base, artworkIds: Array.from({ length: maxProductDesigns + 1 }, (_, i) => i + 1) },
    { ...base, price: 0 },
    { ...base, enabled: true },
  ])
    expect(saveProductCustomizationSchema.safeParse(raw).success).toBe(false);
});
