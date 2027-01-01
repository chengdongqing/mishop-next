import { expect, it } from "vite-plus/test";
import type { State } from "../seed";
import { registerImportedFonts } from "./font-library-registration";
import { importArtworks, repairImportedArtworks } from "./teeinblue-artworks";

const key = "a".repeat(64),
  other = "b".repeat(64),
  missing = "c".repeat(64),
  privateKey = "d".repeat(64);
const url = (k: string) => "/api/customization/media/" + k;

it("registers verified category-only and direct design fonts, never private or non-font assets, idempotently", () => {
  const state: State = {
    nextId: 100,
    records: {
      custom_font_category: [{ id: 1 }],
      custom_resource_relation: [
        { id: 2, relation_id: 1, type: "font", name: "Library font", image_url: url(key) },
        { id: 3, relation_id: 1, type: "font", name: "Duplicate alias", image_url: url(key) },
        { id: 4, relation_id: 1, type: "font", name: "Unavailable", image_url: url(missing) },
        { id: 5, relation_id: 1, type: "font", name: "Private", image_url: url(privateKey) },
        {
          id: 6,
          relation_id: 1,
          type: "font",
          name: "Remote",
          image_url: "https://example.com/font.woff2",
        },
      ],
      custom_template: [
        {
          id: 7,
          templates: [
            {
              layers: [
                {
                  type: "text",
                  tools: { fontType: 2, fontFamily: "Direct font", fontUrl: url(other) },
                },
              ],
            },
          ],
        },
      ],
      media: [
        { id: 8, key, mime: "font/woff2" },
        { id: 9, key: other, mime: "font/ttf" },
        { id: 10, key: privateKey, mime: "font/woff2", upload_scope: "storefront" },
      ],
    },
  };
  expect(registerImportedFonts(state, [1], [7])).toBe(2);
  expect(state.records.custom_font).toEqual([
    expect.objectContaining({ name: "Library font", url: url(key), url_append: url(key) }),
    expect.objectContaining({ name: "Direct font", url: url(other), url_append: url(other) }),
  ]);
  expect(registerImportedFonts(state, [1], [7])).toBe(0);
});

it("imports a font category into the actual reusable library and registers previously missing local assets on repair", () => {
  const source = "https://cdn.example.com/font.woff2";
  const s: State = { nextId: 100, records: {} };
  const conf = {
    clipart_categories: [
      {
        id: "font-group",
        type: "font_category",
        name: "Fonts",
        options: [{ id: "font", name: "Verified font", url: source }],
      },
    ],
    artworks: [
      {
        id: 1,
        name: "Fixture",
        width: 300,
        height: 300,
        data: [{ id: "template", name: "Preview", layers: [] }],
      },
    ],
  };
  const imported = importArtworks(s, conf, []);
  expect(s.records.custom_font ?? []).toHaveLength(0);
  const assets = new Map([[source, url(key)]]);
  s.records.media = [{ id: 99, key, mime: "font/woff2" }];
  const result = {
    artworkIds: [...imported.artworkIds.values()],
    categoryIds: imported.categoryIds,
  };
  repairImportedArtworks(s, conf, result, new Date().toISOString(), [], assets);
  expect(s.records.custom_font).toHaveLength(1);
  expect(s.records.custom_font[0]).toMatchObject({ name: "Verified font", url_append: url(key) });
  importArtworks(s, conf, [], assets);
  expect(s.records.custom_font).toHaveLength(1);
});
