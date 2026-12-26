import { expect, it } from "vite-plus/test";
import { findPreviewVariant } from "./sku-select";
it("POD variant selection keeps the most existing attributes, never invents a missing SKU", () => {
  const skus = [
    {
      id: 1,
      name: "Red S",
      attributes: [
        { name: "Color", value: "Red" },
        { name: "Size", value: "S" },
      ],
    },
    {
      id: 2,
      name: "Blue M",
      attributes: [
        { name: "Color", value: "Blue" },
        { name: "Size", value: "M" },
      ],
    },
    {
      id: 3,
      name: "Blue S",
      attributes: [
        { name: "Color", value: "Blue" },
        { name: "Size", value: "S" },
      ],
    },
  ];
  expect(findPreviewVariant(skus, skus[0], "Color", "Blue")?.id).toBe(3);
  expect(findPreviewVariant(skus, skus[0], "Size", "M")?.id).toBe(2);
  expect(findPreviewVariant(skus, skus[0], "Color", "Green")).toBeUndefined();
});
