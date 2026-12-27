import { expect, it, vi } from "vite-plus/test";
vi.mock("server-only", () => ({}));
import {
  quoteNativeAddonPricing,
  type NativePricingSource,
  type HostPricingSku,
} from "./native-addon-pricing";
import type { ArtworkDetail } from "@pod/contracts/api/v1";
const revision = "a".repeat(64);
const make = () => {
  const art = {
    id: 7,
    name: "Synthetic design",
    document: {
      version: 1,
      templates: [
        {
          tid: 1,
          name: "Print template",
          custom_price: "2.00",
          layers: [
            {
              layer_id: 1,
              type: "option",
              title: "Extra finish",
              visible: true,
              property: {
                base_option: {
                  category: { value: 11, valueDefault: 111 },
                  priceOn: true,
                  price: {
                    value: [
                      { id: 111, price: "1.25" },
                      { id: 112, price: "0.00" },
                    ],
                  },
                  requiredOn: true,
                },
              },
            },
            {
              layer_id: 2,
              type: "text",
              title: "Personalization text",
              visible: true,
              property: {
                individuation_text: {
                  option: 1,
                  priceOn: true,
                  characterPrice: 0.5,
                  characterFreeLimit: 2,
                  inputLimit: 20,
                  requiredOn: true,
                },
              },
            },
            {
              layer_id: 3,
              type: "product",
              title: "Gift packaging",
              visible: true,
              property: { base_product: { category: { value: 12 }, requiredOn: false } },
            },
            {
              layer_id: 4,
              type: "product",
              title: "Second packaging",
              visible: true,
              property: { base_product: { category: { value: 12 }, requiredOn: false } },
            },
          ],
        },
      ],
    },
    resources: [
      { id: 11, list: [{ id: 111 }, { id: 112 }] },
      { id: 12, list: [{ id: 121, product_id: 999, sku_id: 999, sku_price: "0.01" }] },
    ],
  } as unknown as ArtworkDetail;
  const source: NativePricingSource = {
    productId: 101,
    skuId: 1001,
    revision,
    designs: [art],
    approvedAddons: [
      { artworkId: 7, templateId: 1, layerId: 3, optionId: 121, productId: 102, skuId: 1002 },
      { artworkId: 7, templateId: 1, layerId: 4, optionId: 121, productId: 102, skuId: 1002 },
    ],
  };
  const selection = {
    version: 1,
    campaignId: 101,
    podProductId: 101,
    podSkuId: 1001,
    designRevision: revision,
    designs: [
      {
        artworkId: 7,
        templateId: 1,
        answers: [
          { layerId: 1, layerType: "option", value: { id: 111 } },
          { layerId: 2, layerType: "text", value: { text: "AB C D" } },
          { layerId: 3, layerType: "product", value: { id: 121 } },
        ],
      },
    ],
  };
  const base: HostPricingSku = {
    productId: 101,
    skuId: 1001,
    name: "Base",
    price: "9.90",
    enabled: true,
    stock: 20,
    limits: null,
    requiresCustomization: true,
  };
  const addon: HostPricingSku = {
    productId: 102,
    skuId: 1002,
    name: "Gift pack",
    price: "3.20",
    enabled: true,
    stock: 5,
    limits: 5,
    requiresCustomization: false,
  };
  const read = vi.fn(async (p: number, s: number) =>
    p === 101 && s === 1001 ? base : p === 102 && s === 1002 ? addon : null,
  );
  return { source, selection, base, addon, read };
};
it("quotes exact legacy template/option/text fees and authoritative host add-on SKU price using Decimal", async () => {
  const f = make();
  const q = await quoteNativeAddonPricing(f.source, f.selection, 2, f.read);
  expect(q).toMatchObject({
    baseUnit: "9.90",
    baseTotal: "19.80",
    feePerUnit: "4.25",
    feeTotal: "8.50",
    addonTotal: "6.40",
    total: "34.70",
  });
  expect(q.fees.map((x) => x.perUnit)).toEqual(["2.00", "1.25", "1.00"]);
  expect(q.addons[0]).toMatchObject({
    productId: 102,
    skuId: 1002,
    unitPrice: "3.20",
    quantity: 2,
  });
  expect(f.read).toHaveBeenCalledTimes(2);
});
it("rejects stale/different SKU revisions, unknown and hidden answers, omitted paid defaults", async () => {
  for (const mutate of [
    (f: ReturnType<typeof make>) => {
      f.selection.designRevision = "b".repeat(64);
    },
    (f: ReturnType<typeof make>) => {
      f.selection.podSkuId = 9;
    },
    (f: ReturnType<typeof make>) => {
      f.selection.designs[0].answers[0].value.id = 999;
    },
    (f: ReturnType<typeof make>) => {
      f.selection.designs[0].answers.shift();
    },
    (f: ReturnType<typeof make>) => {
      const l = f.source.designs[0].document.templates[0].layers as { visible: boolean }[];
      l[0].visible = false;
    },
  ]) {
    const f = make();
    mutate(f);
    await expect(quoteNativeAddonPricing(f.source, f.selection, 1, f.read)).rejects.toThrow();
  }
});
it("rejects a forged fee or SKU override, unapproved binding and unavailable host SKU", async () => {
  const f = make();
  Object.assign(f.selection.designs[0].answers[2].value, { sku_id: 555, price: "0.00" });
  await expect(quoteNativeAddonPricing(f.source, f.selection, 1, f.read)).rejects.toThrow(
    /Client price/,
  );
  const g = make();
  g.source.approvedAddons = [];
  await expect(quoteNativeAddonPricing(g.source, g.selection, 1, g.read)).rejects.toThrow(
    /approved host SKU/,
  );
  const h = make();
  h.addon.requiresCustomization = true;
  await expect(quoteNativeAddonPricing(h.source, h.selection, 1, h.read)).rejects.toThrow(
    /Host SKU/,
  );
});
it("aggregates repeated same add-on SKU quantities and checks host stock and limits", async () => {
  const f = make();
  f.selection.designs[0].answers.push({ layerId: 4, layerType: "product", value: { id: 121 } });
  await expect(quoteNativeAddonPricing(f.source, f.selection, 3, f.read)).rejects.toThrow(
    /inventory or purchase limit/,
  );
  const q = await quoteNativeAddonPricing(f.source, f.selection, 2, f.read);
  expect(q.addons).toHaveLength(2);
  expect(q.addonTotal).toBe("12.80");
  expect(q.total).toBe("41.10");
});
it("rejects invalid/negative fee configuration and missing priced text rather than silently dropping it", async () => {
  const f = make();
  f.source.designs[0].document.templates[0].custom_price = "-1";
  await expect(quoteNativeAddonPricing(f.source, f.selection, 1, f.read)).rejects.toThrow(
    /Invalid configured price/,
  );
  const g = make();
  g.selection.designs[0].answers.splice(1, 1);
  await expect(quoteNativeAddonPricing(g.source, g.selection, 1, g.read)).rejects.toThrow();
});

it("never charges or requires disabled or conditionally hidden priced text", async () => {
  for (const hiddenByRule of [false, true]) {
    const f = make();
    const layers = f.source.designs[0].document.templates[0].layers as {
      property: { condition?: unknown; individuation_text: { layerToggleOn?: boolean } };
    }[];
    const text = layers[1];
    if (hiddenByRule) {
      text.property.condition = { type: 1, layer: { value: 1, valueTargetIds: [112] } };
    } else {
      text.property.individuation_text.layerToggleOn = true;
    }
    f.selection.designs[0].answers.splice(1, 1);
    const quote = await quoteNativeAddonPricing(f.source, f.selection, 2, f.read);
    expect(quote.feePerUnit).toBe("3.25");
    expect(quote.fees.some((fee) => fee.kind === "text")).toBe(false);
  }
});
