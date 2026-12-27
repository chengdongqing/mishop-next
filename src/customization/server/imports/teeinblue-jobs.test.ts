import { expect, it, vi } from "vite-plus/test";
import type { State } from "../seed";
import { startTeeinblueJob, getTeeinblueJob, startTeeinblueRepair } from "./teeinblue-jobs";
import { importArtworks } from "./teeinblue-artworks";
const h = vi.hoisted(() => {
  const state: State = {
    nextId: 2,
    records: { custom_category: [{ id: 1, name: "Synthetic category", pid: 0 }] },
  };
  const config = {
    id: 100,
    name: "Synthetic source",
    artworks: [
      {
        id: 20,
        name: "Native draft",
        width: 500,
        height: 500,
        data: [
          {
            id: "t",
            name: "Template",
            positions: ["text"],
            layers: [
              {
                id: "text",
                type: "text",
                name: "Text",
                text: "Fixture text",
                custom_font: { family: "Arial", size: 30 },
                left: 100,
                top: 100,
              },
            ],
          },
        ],
      },
    ],
    campaign_products: [{ id: 999, product_id: 999, campaign_mockups: [{ id: 123 }] }],
    campaign_artworks: [{ id: 20 }],
  };
  return { state, config, assetCalls: [] as unknown[] };
});
vi.mock("server-only", () => ({}));
vi.mock("../store", () => ({
  accessState: async <T>(write: boolean, fn: (state: State) => T) => {
    const value = structuredClone(h.state);
    const result = fn(value);
    if (write) {
      h.state.nextId = value.nextId;
      h.state.records = value.records;
    }
    return result;
  },
}));
vi.mock("../google-fonts-instance", () => ({
  googleFonts: {
    variants: async () => {
      throw Error("not requested");
    },
    asset: async () => {
      throw Error("not requested");
    },
  },
}));
vi.mock("./teeinblue-source", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./teeinblue-source")>();
  return {
    ...actual,
    fetchTeeinblueConfig: async () => ({
      sourceIdentity: "fixture-shop.myshopify.com:100",
      config: structuredClone(h.config),
    }),
    validateConfig: () => ({
      artworks: 1,
      templates: 1,
      layers: 1,
      products: 1,
      variants: 1,
      mockups: 1,
      categories: 0,
      options: 0,
    }),
  };
});
vi.mock("./teeinblue-assets", () => ({
  downloadTeeinblueAssets: async (
    config: unknown,
    _rights: boolean,
    _warnings: unknown,
    onProgress: (a: number, b: number, c: number) => Promise<void>,
  ) => {
    h.assetCalls.push(config);
    await onProgress(0, 0, 0);
    return { assetUrls: new Map(), media: [] };
  },
}));
async function completed(id: number) {
  for (let i = 0; i < 100; i++) {
    const j = await getTeeinblueJob(id);
    if (j.status === "completed" || j.status === "failed") return j;
    await new Promise((r) => setTimeout(r, 5));
  }
  throw Error("job timeout");
}
it("native URL job creates only reusable artwork draft; idempotent reimport and explicit repair never create legacy commerce", async () => {
  const input = {
    sourceUrl: "https://fixture-shop.myshopify.com/products/synthetic-fixture",
    categoryId: 1,
    downloadAssets: true,
  };
  const started = await startTeeinblueJob(input),
    first = await completed(started.id);
  expect(first.status).toBe("completed");
  expect(first.result).toMatchObject({ campaignId: 0, productIds: [], reused: false });
  expect(first.result?.artworkIds).toHaveLength(1);
  expect(first.result?.warnings.some((w) => w.code === "host-catalog-owned")).toBe(true);
  expect(h.state.records.custom_template).toHaveLength(1);
  expect(h.state.records.custom_template[0]).toMatchObject({ status: "0", publish: false });
  expect(h.state.records.custom_activity ?? []).toHaveLength(0);
  expect(h.state.records.product ?? []).toHaveLength(0);
  expect(h.state.records.orders ?? []).toHaveLength(0);
  expect(h.assetCalls[0]).toMatchObject({ campaign_products: [], campaign_artworks: [] });
  expect("sourceFingerprint" in first).toBe(false);
  const repeat = await startTeeinblueJob(input);
  expect(repeat.id).toBe(started.id);
  expect(h.state.records.custom_template).toHaveLength(1);
  const repair = await startTeeinblueRepair(started.id),
    second = await completed(repair.id);
  expect(second.status).toBe("completed");
  expect(second.result).toMatchObject({
    campaignId: 0,
    productIds: [],
    reused: true,
    artworkIds: first.result!.artworkIds,
    repair: { mockupsFixed: 0, productsFixed: 0 },
  });
  expect(h.state.records.custom_template).toHaveLength(1);
  expect(h.state.records.custom_activity ?? []).toHaveLength(0);
  expect(h.state.records.product ?? []).toHaveLength(0);
  expect(h.assetCalls[1]).toMatchObject({ campaign_products: [], campaign_artworks: [] });
});

// Imported form rank follows explicit source global positions, then template
// positions. Neither painter order nor the historical stable layer IDs move.
it("imports authoritative form positions in ascending order independently of painter order", () => {
  const state: State = {
    nextId: 2,
    records: { custom_category: [{ id: 1, name: "Synthetic category", pid: 0 }] },
  };
  const config = structuredClone(h.config);
  const template = config.artworks[0].data[0];
  const text = template.layers[0];
  template.layers = [
    { ...text, id: "first", name: "First" },
    { ...text, id: "second", name: "Second" },
    { ...text, id: "third", name: "Third" },
  ];
  template.positions = ["second", "first", "third"];
  importArtworks(
    state,
    { ...config, field_positions: ["third", "missing", "first", "third"] },
    1,
    [],
  );
  const layers: { title: string; id: number; index_preview: number; index_layer: number }[] =
    state.records.custom_template[0].templates[0].layers;
  expect([...layers].sort((a, b) => a.index_preview - b.index_preview).map((l) => l.title)).toEqual(
    ["Third", "First", "Second"],
  );
  expect([...layers].sort((a, b) => a.index_layer - b.index_layer).map((l) => l.title)).toEqual([
    "First",
    "Second",
    "Third",
  ]);
  expect(layers.map((l) => [l.title, l.id])).toEqual([
    ["Second", 1],
    ["First", 2],
    ["Third", 3],
  ]);
});

it("imports verified primary raster dimensions and never invents unknown option sizes", () => {
  const key = "a".repeat(64),
    url = "https://example.com/actual.png",
    thumb = "https://example.com/thumbnail.png";
  const state: State = {
    nextId: 3,
    records: {
      custom_category: [{ id: 1, name: "Fixture", pid: 0 }],
      media: [{ id: 2, key, mime: "image/png", width: 300, height: 400 }],
    },
  };
  const config = {
    ...structuredClone(h.config),
    clipart_categories: [
      {
        id: "pixel-options",
        name: "Pixel options",
        type: "clipart",
        options: [
          { id: "known", name: "Known", url, thumbnail: thumb },
          { id: "unknown", name: "Unknown", url: "https://example.com/unknown.png" },
        ],
      },
    ],
  };
  importArtworks(state, config, 1, [], new Map([[url, "/api/customization/media/" + key]]));
  const options = state.records.custom_resource_relation;
  expect(options.find((o) => o.name === "Known")).toMatchObject({ width: "300", height: "400" });
  expect(options.find((o) => o.name === "Unknown")).not.toHaveProperty("width");
  expect(options.find((o) => o.name === "Unknown")).not.toHaveProperty("height");
});
