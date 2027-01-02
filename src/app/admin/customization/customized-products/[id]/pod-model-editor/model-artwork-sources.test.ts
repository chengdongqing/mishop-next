// @vitest-environment jsdom
import { expect, it, vi } from "vite-plus/test";
import type { IArtwork, IArtworkLayer } from "@pod/types/artwork";
import filterLayers from "@pod/utils/artwork/filterLayers";
vi.mock("@pod/utils/artwork/normalizeArtwork", () => ({ default: async () => {} }));
import { prepareModelArtwork } from "./model-artwork-sources";
it("initializes the model's default option so conditional back-face artwork is visible", async () => {
  const base = { visible: true, tools: {}, pid: 0, index_layer: 1, index_preview: 1 };
  const option = {
    ...base,
    id: 22,
    layer_id: 22,
    type: "option",
    title: "Quote",
    property: { base_option: { category: { value: 21, valueDefault: 892 } } },
  } as IArtworkLayer;
  const front = {
    ...base,
    id: 20,
    layer_id: 20,
    type: "color",
    title: "Front",
    property: {},
  } as IArtworkLayer;
  const back = {
    ...base,
    id: 23,
    layer_id: 23,
    type: "image",
    title: "Default Quote",
    property: {
      condition: {
        type: 1,
        layer: { value: 22, valueType: "option", valueTargetIds: [892] },
        loadOn: true,
      },
    },
  } as IArtworkLayer;
  const alternative = {
    ...base,
    id: 24,
    layer_id: 24,
    type: "image",
    title: "Custom Quote",
    property: {
      condition: {
        type: 1,
        layer: { value: 22, valueType: "option", valueTargetIds: [893] },
        loadOn: false,
      },
    },
  } as IArtworkLayer;
  const artwork = {
    id: 900,
    name: "Dogs test",
    width: 200,
    high: 100,
    templates: [{ id: 1, layers: [front, option, back, alternative] }],
    clipart_categories: [
      {
        id: 21,
        category_type: "additional_options",
        type: 3,
        list: [
          { id: 892, name: "Default" },
          { id: 893, name: "Custom" },
        ],
      },
    ],
  } as unknown as IArtwork;
  expect(filterLayers(artwork.templates[0].layers, []).map((l) => l.id)).not.toContain(23);
  const prepared = await prepareModelArtwork(artwork);
  expect(prepared).toBeTruthy();
  expect(
    prepared!.formGroups.some((g) => g.layer_id === 22 && g.children.some((c) => c.value === 892)),
  ).toBe(true);
  expect(filterLayers(artwork.templates[0].layers, prepared!.formGroups).map((l) => l.id)).toEqual([
    20, 23,
  ]);
});
