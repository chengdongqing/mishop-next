import { expect, it } from "vite-plus/test";
import { emptyPresentation } from "@/modules/customization/product-presentation-model";
import { hasProductSpecificDraft, retargetDraftPresentation } from "./draft-product-switch";
it("clears incompatible product geometry only on explicit change and preserves generic form settings", () => {
  const previous = {
    ...emptyPresentation(),
    configurationName: "My custom product",
    regions: [{ artworkId: 7, widthMm: 45, heightMm: 60, dpi: 300 }],
    skuRules: [{ skuId: 155, designs: [{ artworkId: 7, templateId: 3 }] }],
    galleryOrder: ["catalog:old-product"],
    hiddenCatalogImages: ["/old-product.png"],
    display: {
      formMode: "drawer" as const,
      mobilePreview: true,
      previewButton: true,
      previewQuality: 0.9,
    },
  };
  expect(hasProductSpecificDraft(previous)).toBe(true);
  const retarget = retargetDraftPresentation(previous);
  expect(hasProductSpecificDraft(retarget)).toBe(false);
  expect(retarget.display).toEqual({
    formMode: "drawer",
    mobilePreview: false,
    previewButton: false,
    previewQuality: 0.9,
  });
  expect(previous.regions).toHaveLength(1);
  expect(previous.skuRules[0].designs[0].artworkId).toBe(7);
  expect(retarget.galleryOrder).toBeUndefined();
  expect(retarget.hiddenCatalogImages).toBeUndefined();
  expect(retarget.configurationName).toBe("My custom product");
});
