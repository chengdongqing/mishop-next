import { describe, expect, it } from "vite-plus/test";
import type { ArtworkDetail } from "@pod/contracts/api/v1";
import {
  buildAdminDraftCampaign,
  draftCompositionChoices,
  draftCompositionMockups,
} from "./admin-draft-composition";
import { emptyPresentation } from "./product-presentation-model";
const artwork = (id: number): ArtworkDetail => ({
  id,
  name: "Design " + id,
  createdAt: null,
  updatedAt: null,
  categoryId: 1,
  width: 400,
  height: 300,
  style: "",
  type: "",
  status: "draft",
  published: false,
  updateRequired: false,
  previewImageUrl: null,
  thumbnailUrl: null,
  document: {
    version: 1,
    templates: [{ id: 1 }, { id: 2 }],
    simpleTemplates: [{ id: 1 }, { id: 2 }],
  },
  resources: [],
});
describe("private admin draft composition", () => {
  it("selects actual SKU mapping/template and preserves price/stock", () => {
    const presentation = emptyPresentation();
    presentation.skuRules = [{ skuId: 9, designs: [{ artworkId: 2, templateId: 2 }] }];
    const choices = draftCompositionChoices([1, 2], presentation, 9);
    expect(choices).toEqual([{ artworkId: 2, templateId: 2 }]);
    expect(draftCompositionChoices([1, 2], presentation, 10).map((x) => x.artworkId)).toEqual([
      1, 2,
    ]);
    const c = buildAdminDraftCampaign(
      { id: 6, name: "Host product", enabled: true, price: "9.90" },
      { id: 9, name: "Actual SKU", price: "7.25", stock: 3 },
      [artwork(1), artwork(2)],
      choices,
    );
    expect(c.published).toBe(false);
    expect(c.products[0].product?.price).toBe("7.25");
    expect(c.products[0].product?.stock).toBe(3);
    expect(c.products[0].printAreas.map((a) => a.artworkId)).toEqual([2]);
    expect(c.products[0].printAreas[0].artwork?.document.simpleTemplates).toEqual([{ id: 2 }]);
    expect(() =>
      buildAdminDraftCampaign(
        { id: 6, name: "Host", enabled: true },
        undefined,
        [artwork(1)],
        [{ artworkId: 1, templateId: 4 }],
      ),
    ).toThrow();
  });
  it("omits mockups that cannot render any selected SKU design", () => {
    const presentation = emptyPresentation();
    const layer = {
      id: 1,
      artworkId: 1,
      left: 0,
      top: 0,
      width: 100,
      height: 100,
      angle: 0,
      opacity: 1,
      originX: "left" as const,
      originY: "top" as const,
    };
    presentation.mockups = [
      {
        id: 1,
        name: "base",
        imageUrl: "/local.png",
        width: 200,
        height: 200,
        skuIds: [9],
        layers: [layer],
      },
    ];
    expect(draftCompositionMockups(presentation, 9, [1])).toHaveLength(1);
    expect(draftCompositionMockups(presentation, 9, [2])).toEqual([]);
    expect(draftCompositionMockups(presentation, 10, [1])).toEqual([]);
  });
});
