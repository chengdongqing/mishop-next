import { expect, it } from "vite-plus/test";
import { emptyPresentation, validatePresentation } from "./product-presentation-model";
const art = [
    {
      id: 10,
      name: "front",
      width: 400,
      height: 300,
      templates: [
        { id: 1, name: "A" },
        { id: 2, name: "B" },
      ],
    },
  ],
  skus = [
    { id: 100, name: "red" },
    { id: 101, name: "blue" },
  ];
it("validates actual host SKU, bound design/template, 300 DPI and preserved aspect ratio", () => {
  const value = {
    ...emptyPresentation(),
    regions: [{ artworkId: 10, widthMm: (400 * 25.4) / 300, heightMm: 25.4, dpi: 300 }],
    skuRules: [{ skuId: 100, designs: [{ artworkId: 10, templateId: 2 }] }],
  };
  expect(validatePresentation(value, art, skus)).toEqual(value);
  const invalid = [
    { ...value, regions: [{ ...value.regions[0], heightMm: 26 }] },
    { ...value, regions: [{ ...value.regions[0], dpi: 72 }] },
    { ...value, skuRules: [{ skuId: 999, designs: [{ artworkId: 10 }] }] },
    { ...value, skuRules: [{ skuId: 100, designs: [{ artworkId: 10, templateId: 999 }] }] },
    { ...value, skuRules: [...value.skuRules, ...value.skuRules] },
  ];
  for (const raw of invalid) expect(() => validatePresentation(raw, art, skus)).toThrow();
});
