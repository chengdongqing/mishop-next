import { expect, it } from "vite-plus/test";
import {
  emptyPresentation,
  validatePresentation,
  nativePresentationSchema,
  isEmptyPresentation,
} from "./product-presentation-model";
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

it("stores a separate optional customization name, trims it, and accepts old drafts without a name", () => {
  const old = emptyPresentation();
  expect(nativePresentationSchema.parse(old)).toEqual(old);
  expect(isEmptyPresentation(old)).toBe(true);
  const draft = validatePresentation({ ...old, configurationName: "  Custom mug  " }, [], []);
  expect(draft.configurationName).toBe("Custom mug");
  expect(isEmptyPresentation(draft)).toBe(false);
  expect(nativePresentationSchema.safeParse({ ...old, configurationName: "   " }).success).toBe(
    false,
  );
  expect(
    nativePresentationSchema.safeParse({ ...old, configurationName: "x".repeat(201) }).success,
  ).toBe(false);
});

it("persists removal of only actual catalog candidates, retaining an independently configured model and mappings", () => {
  const original = "/catalog/washing-machine.png";
  const skuImages = [
    { ...skus[0], imageUrl: original, galleryUrls: ["/catalog/back.png"] },
    skus[1],
  ];
  const draft = {
    ...emptyPresentation(),
    hiddenCatalogImages: [original, original, "/foreign.png"],
    galleryOrder: ["catalog:" + original, "mockup:1", "catalog:/catalog/back.png"],
    skuRules: [{ skuId: 100, designs: [{ artworkId: 10 }] }],
    mockups: [
      {
        id: 1,
        name: "Model",
        imageUrl: "/api/customization/media/savedModel",
        width: 400,
        height: 300,
        skuIds: [100],
        layers: [
          {
            id: 1,
            artworkId: 10,
            left: 0,
            top: 0,
            width: 100,
            height: 75,
            angle: 0,
            opacity: 1,
            originX: "left" as const,
            originY: "top" as const,
          },
        ],
      },
    ],
  };
  const saved = validatePresentation(draft, art, skuImages, original);
  const reload = nativePresentationSchema.parse(JSON.parse(JSON.stringify(saved)));
  expect(reload.hiddenCatalogImages).toEqual([original]);
  expect(reload.galleryOrder).toEqual(["mockup:1", "catalog:/catalog/back.png"]);
  expect(reload.mockups).toEqual(draft.mockups);
  expect(reload.skuRules).toEqual(draft.skuRules);
  expect(skuImages[0]).toMatchObject({ imageUrl: original });
  const restored = validatePresentation(
    { ...reload, hiddenCatalogImages: [] },
    art,
    skuImages,
    original,
  );
  expect(restored.hiddenCatalogImages).toBeUndefined();
  expect(restored.mockups).toEqual(draft.mockups);
});

it("persists measured SKU+artwork override, preserves explicit shared fallback and rejects unrelated or duplicate assignments", () => {
  const shared = { artworkId: 10, widthMm: 100, heightMm: 75, dpi: 300 };
  const specific = { ...shared, skuId: 100, widthMm: 200, heightMm: 150 };
  const draft = {
    ...emptyPresentation(),
    regions: [shared, specific],
    skuRules: [{ skuId: 100, designs: [{ artworkId: 10, templateId: 1 }] }],
  };
  const saved = validatePresentation(draft, art, skus);
  expect(nativePresentationSchema.parse(JSON.parse(JSON.stringify(saved))).regions).toEqual([
    shared,
    specific,
  ]);
  expect(validatePresentation({ ...draft, regions: [specific] }, art, skus).regions).toEqual([
    specific,
  ]);
  expect(() =>
    validatePresentation({ ...draft, regions: [shared, specific, specific] }, art, skus),
  ).toThrow();
  expect(() =>
    validatePresentation({ ...draft, regions: [{ ...specific, skuId: 999 }] }, art, skus),
  ).toThrow();
  const otherArt = [...art, { ...art[0], id: 20 }];
  expect(() =>
    validatePresentation({ ...draft, regions: [{ ...specific, artworkId: 20 }] }, otherArt, skus),
  ).toThrow();
});
it("bounds physical output by effective variant instead of summing independent SKU print files", () => {
  const variants = Array.from({ length: 4 }, (_, i) => ({ id: 100 + i, name: "SKU " + i }));
  const regions = variants.map((s) => ({
    artworkId: 10,
    skuId: s.id,
    widthMm: 500,
    heightMm: 375,
    dpi: 300,
  }));
  expect(
    validatePresentation({ ...emptyPresentation(), regions }, art, variants).regions,
  ).toHaveLength(4);
  expect(() =>
    validatePresentation(
      { ...emptyPresentation(), regions: [{ ...regions[0], widthMm: 1000, heightMm: 750 }] },
      art,
      variants,
    ),
  ).toThrow();
});
