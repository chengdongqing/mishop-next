import { describe, expect, it } from "vite-plus/test";
import {
  projectPodCampaign,
  validatePodCustomization,
  type PodProjection,
} from "./simple-customization-preview";

const text = {
  id: 1,
  layer_id: 1,
  pid: 0,
  title: "Name",
  type: "text",
  visible: true,
  index_layer: 2,
  index_preview: 2,
  tools: {
    left: 100,
    top: 80,
    width: 180,
    height: 40,
    angle: 0,
    originX: "center",
    originY: "center",
    fontFamily: "Arial",
    fontSize: 30,
    textAlign: "center",
    fill: "#111111",
    text: "Your name",
  },
  property: {
    base_text: { option: 1, text: "Your name" },
    individuation_text: { option: 1, inputType: 1, inputLimit: 12, requiredOn: true },
  },
};
const choice = {
  id: 2,
  layer_id: 2,
  pid: 0,
  title: "Style",
  type: "option",
  visible: true,
  index_layer: 3,
  index_preview: 1,
  tools: { left: 0, top: 0, width: 0, height: 0, angle: 0, originX: "left", originY: "top" },
  property: {
    base_option: {
      text: "Style",
      requiredOn: true,
      priceOn: false,
      category: { value: 9, valueDefault: 22 },
    },
  },
};
const background = {
  id: 3,
  layer_id: 3,
  pid: 0,
  title: "Background",
  type: "color",
  visible: true,
  index_layer: 1,
  index_preview: 3,
  tools: { left: 0, top: 0, width: 200, height: 160, angle: 0, fill: "#fff" },
  property: { base_color: { option: 0 } },
};
function fixture() {
  return {
    id: 4,
    name: "Native POD fixture",
    published: true,
    publicationCurrent: true,
    settings: {},
    products: [
      {
        productId: 5,
        product: { id: 5, name: "Mug", enabled: true },
        mockups: [],
        printAreas: [
          {
            artworkId: 6,
            width: 200,
            height: 160,
            artwork: {
              id: 6,
              name: "Name design",
              published: true,
              width: 200,
              height: 160,
              document: {
                version: 1,
                templates: [
                  {
                    id: 7,
                    tid: 7,
                    name: "Default",
                    layers: [
                      structuredClone(text),
                      structuredClone(choice),
                      structuredClone(background),
                    ],
                  },
                ],
              },
              resources: [
                {
                  id: 9,
                  list: [
                    { id: 22, name: "Classic" },
                    { id: 23, name: "Modern" },
                  ],
                },
              ],
            },
          },
        ],
      },
    ],
  };
}
function unwrap(result: ReturnType<typeof projectPodCampaign>): PodProjection {
  expect(result.ok).toBe(true);
  if (!result.ok) throw new Error(result.message);
  return result.projection;
}
function input(projection: PodProjection, selections: Record<string, string> = {}) {
  return {
    version: 1,
    campaignId: 4,
    podProductId: 5,
    designRevision: projection.designRevision,
    selections,
  };
}

describe("POD native storefront projection", () => {
  it("preserves a published design's center anchor, painter order and allowed text/choice fields", () => {
    const projection = unwrap(projectPodCampaign(fixture(), 5));
    expect(projection.purchasable).toBe(true);
    expect(projection.designRevision).toMatch(/^[a-f0-9]{64}$/);
    expect(projection.designs[0].layers.map((layer) => layer.kind)).toEqual(["color", "text"]);
    expect(projection.designs[0].layers[1]).toMatchObject({
      left: 100,
      top: 80,
      originX: "center",
      originY: "center",
      text: "Your name",
    });
    expect(projection.fields).toMatchObject([
      {
        kind: "choice",
        defaultValue: "22",
        options: [
          { value: "22", label: "Classic" },
          { value: "23", label: "Modern" },
        ],
      },
      { kind: "text", maxLength: 12, required: true },
    ]);
    const legacy = fixture();
    const old = legacy.products[0].printAreas[0].artwork.document.templates[0].layers[0].tools;
    Object.assign(old, { originX: "left", left: 10 });
    expect(unwrap(projectPodCampaign(legacy, 5)).designs[0].layers[1].left).toBe(100);
  });
  it("validates and recomputes canonical display and immutable production snapshot", () => {
    const projection = unwrap(projectPodCampaign(fixture(), 5));
    const [style, name] = projection.fields.map((field) => field.key);
    const good = validatePodCustomization(
      projection,
      input(projection, { [name]: "James", [style]: "23" }),
    );
    expect(good.ok).toBe(true);
    if (!good.ok) throw new Error(good.message);
    expect(good.snapshot.display).toEqual([
      { label: "Style", value: "Modern" },
      { label: "Name", value: "James" },
    ]);
    expect(good.snapshot.production).toMatchObject({
      designRevision: projection.designRevision,
      designs: projection.designs,
      purchasable: true,
    });
    expect(good.snapshot.production).not.toBe(projection);
    expect(validatePodCustomization(projection, input(projection, { [name]: " " })).ok).toBe(false);
    expect(
      validatePodCustomization(projection, input(projection, { [name]: "X".repeat(13) })).ok,
    ).toBe(false);
    expect(
      validatePodCustomization(projection, input(projection, { [name]: "James", [style]: "999" }))
        .ok,
    ).toBe(false);
    expect(
      validatePodCustomization(projection, input(projection, { [name]: "James", price: "0.01" }))
        .ok,
    ).toBe(false);
    expect(
      validatePodCustomization(projection, {
        ...input(projection, { [name]: "James" }),
        display: [{ label: "fake", value: "fake" }],
      }).ok,
    ).toBe(false);
    expect(
      validatePodCustomization(projection, {
        ...input(projection, { [name]: "James" }),
        designRevision: "a".repeat(64),
      }).ok,
    ).toBe(false);
    expect(
      validatePodCustomization(projection, {
        ...input(projection, { [name]: "James" }),
        campaignId: 99,
      }).ok,
    ).toBe(false);
  });
  it("revision changes for design changes, not JSON key order", () => {
    const campaign = fixture(),
      original = unwrap(projectPodCampaign(campaign, 5));
    expect(unwrap(projectPodCampaign(JSON.parse(JSON.stringify(campaign)), 5)).designRevision).toBe(
      original.designRevision,
    );
    const rearranged = {
      published: true,
      products: campaign.products,
      settings: campaign.settings,
      name: campaign.name,
      publicationCurrent: true,
      id: 4,
    };
    expect(unwrap(projectPodCampaign(rearranged, 5)).designRevision).toBe(original.designRevision);
    Object.assign(
      campaign.products[0].printAreas[0].artwork.document.templates[0].layers[0].tools,
      { left: 101 },
    );
    expect(unwrap(projectPodCampaign(campaign, 5)).designRevision).not.toBe(
      original.designRevision,
    );
  });
  it("fails closed for unavailable, conditional, paid, multi-template or SKU-dependent designs", () => {
    const unpublished = fixture();
    unpublished.published = false;
    expect(projectPodCampaign(unpublished, 5).ok).toBe(false);
    const conditional = fixture();
    Object.assign(
      conditional.products[0].printAreas[0].artwork.document.templates[0].layers[0].property,
      { condition: { type: 1, layer: { value: 2, valueTargetIds: [22] } } },
    );
    expect(projectPodCampaign(conditional, 5).ok).toBe(false);
    const paid = fixture();
    Object.assign(
      (paid.products[0].printAreas[0].artwork.document.templates[0].layers[0] as typeof text)
        .property.individuation_text,
      { priceOn: true },
    );
    expect(projectPodCampaign(paid, 5).ok).toBe(false);
    const multi = fixture();
    multi.products[0].printAreas[0].artwork.document.templates.push({
      ...multi.products[0].printAreas[0].artwork.document.templates[0],
      tid: 8,
    });
    expect(projectPodCampaign(multi, 5).ok).toBe(false);
    const linked = fixture();
    Object.assign(linked.products[0].printAreas[0], { skuIds: [10] });
    expect(projectPodCampaign(linked, 5).ok).toBe(false);
  });
  it("does not fetch or expose remote/unmapped images; explicit local raster mapping is preview-only", () => {
    const sample = fixture();
    const remote = "https://outside.example/design.png";
    sample.products[0].printAreas[0].artwork.document.templates[0].layers.push({
      id: 4,
      layer_id: 4,
      pid: 0,
      title: "Image",
      type: "image",
      visible: true,
      index_layer: 4,
      index_preview: 4,
      tools: {
        left: 10,
        top: 10,
        width: 20,
        height: 20,
        angle: 0,
        originX: "left",
        originY: "top",
      },
      property: { individuation_image: { option: 0 } },
      url: remote,
    } as never);
    expect(projectPodCampaign(sample, 5).ok).toBe(false);
    expect(
      projectPodCampaign(sample, 5, { [remote]: "https://outside.example/other.png" }).ok,
    ).toBe(false);
    expect(projectPodCampaign(sample, 5, { [remote]: "/assets/unsafe.svg" }).ok).toBe(false);
    const projection = unwrap(projectPodCampaign(sample, 5, { [remote]: "/assets/local.png" }));
    expect(projection.purchasable).toBe(false);
    expect(projection.designs[0].layers[2].imageUrl).toBe("/assets/local.png");
    expect(JSON.stringify(projection)).not.toContain("outside.example");
    expect(
      validatePodCustomization(
        projection,
        input(projection, { [projection.fields[0].key]: "James" }),
      ).ok,
    ).toBe(false);
  });
});
