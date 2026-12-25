import { it, expect, vi } from "vite-plus/test";
import { readFileSync } from "node:fs";
import type { PoolConnection } from "mysql2/promise";
import {
  prepareRichNativePreview,
  verifyRichNativePreview,
  richNativeClientData,
  restrictRichNativePreview,
  validateRichNativeSelection,
} from "./native-preview-rich";
import { runtimeRevision } from "@pod/server/portable/runtime-artifact";
vi.mock("server-only", () => ({}));
const fixture = JSON.parse(
  readFileSync(
    new URL("../../docs/examples/pod-runtime-rich-fixture.json", import.meta.url),
    "utf8",
  ),
);
const original = fixture.campaign.products[0].printAreas[0].artwork;
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2E0AAAAASUVORK5CYII=",
  "base64",
);
const product = { id: 154, name: "Synthetic host product" };
function source() {
  const artwork = JSON.parse(
    JSON.stringify(original).replaceAll("/api/media/", "/api/customization/media/"),
  );
  const payload = {
    id: artwork.id,
    name: artwork.name,
    width: artwork.width,
    high: artwork.height,
    templates: artwork.document.templates,
    clipart_categories: [],
    hiddenAdminNote: "not for buyer",
  };
  const categories = artwork.resources.map((r: Record<string, unknown>) => ({
    collection:
      r.category_type === "additional_options"
        ? "custom_additional_options"
        : "custom_cli_part_category",
    id: r.id,
    payload: { ...r, list: undefined },
  }));
  const options = artwork.resources.flatMap((r: { list?: Record<string, unknown>[] }) =>
    (r.list ?? []).map((o) => ({ collection: "custom_resource_relation", id: o.id, payload: o })),
  );
  const execute = vi.fn(async (sql: string, values: unknown[]) => {
    if (sql.includes("collection IN"))
      return [categories.filter((r: { id: unknown }) => values.includes(r.id))];
    if (sql.includes("collection='custom_cli_part_category'"))
      return [
        categories.filter((r: { payload: { pid: unknown } }) => values.includes(r.payload.pid)),
      ];
    if (sql.includes("collection='custom_resource_relation'"))
      return [
        options.filter((r: { payload: { relation_id: unknown } }) =>
          values.includes(r.payload.relation_id),
        ),
      ];
    if (sql.includes("OCTET_LENGTH")) return [[{ mime: "image/png", size: png.length }]];
    if (sql.includes("SELECT mime,bytes")) return [[{ mime: "image/png", bytes: png }]];
    throw Error("unexpected SQL");
  });
  return {
    designs: [{ id: payload.id, payload }],
    connection: { execute } as unknown as PoolConnection,
    execute,
  };
}
it("publishes actual scoped resource choices and multiple native templates; client sees only approved remapped asset refs and validated branches", async () => {
  const s = source();
  const prepared = await prepareRichNativePreview({ ...s, product });
  expect(prepared.ok).toBe(true);
  if (!prepared.ok) throw Error(prepared.message);
  const snapshot = prepared.snapshot;
  expect(verifyRichNativePreview(snapshot)).toEqual(snapshot);
  expect(snapshot.designs[0].document.templates).toHaveLength(2);
  const restricted = restrictRichNativePreview(snapshot, [
    { artworkId: original.id, templateId: 1 },
  ]);
  expect(restricted.designs[0].document.templates).toHaveLength(1);
  expect(restricted.digest).not.toBe(snapshot.digest);
  expect(verifyRichNativePreview(restricted)).toEqual(restricted);
  expect(() =>
    restrictRichNativePreview(snapshot, [{ artworkId: original.id, templateId: 999 }]),
  ).toThrow();
  expect(snapshot.designs[0].resources.length).toBeGreaterThan(1);
  expect(snapshot.validationAvailable).toBe(true);
  expect(snapshot.assets.length).toBeGreaterThan(0);
  const client = richNativeClientData(snapshot, 3);
  expect(client.campaign.products[0].mockups).toEqual([]);
  expect(JSON.stringify(client)).not.toContain("/api/customization/media/");
  expect(JSON.stringify(client)).not.toContain("hiddenAdminNote");
  expect(JSON.stringify(client)).toContain("/api/customization/public-preview/154/3/assets/");
  const selection = {
    version: 1,
    campaignId: 154,
    podProductId: 154,
    designRevision: snapshot.digest,
    designs: [
      {
        artworkId: original.id,
        templateId: 1,
        answers: [
          { layerId: 2, layerType: "option", value: { id: 101 } },
          { layerId: 3, layerType: "image", value: { id: 204 } },
          { layerId: 4, layerType: "text", value: { text: "Synthetic Dog" } },
        ],
      },
    ],
  };
  expect(validateRichNativeSelection(snapshot, selection).designs[0].answers).toHaveLength(3);
  expect(
    validateRichNativeSelection(restricted, { ...selection, designRevision: restricted.digest })
      .designs[0].answers,
  ).toHaveLength(3);
  expect(() => validateRichNativeSelection(snapshot, { ...selection, price: 1 })).toThrow();
  const hidden = structuredClone(selection);
  hidden.designs[0].answers.push({ layerId: 5, layerType: "text", value: { text: "Hidden" } });
  expect(() => validateRichNativeSelection(snapshot, hidden)).toThrow();
  const changed = structuredClone(snapshot);
  changed.assets[0].storageKey = "other-private";
  const { digest: _, ...rest } = changed;
  changed.digest = runtimeRevision(rest);
  expect(verifyRichNativePreview(changed)).toBeNull();
  const leaked = structuredClone(snapshot);
  Object.assign(leaked.designs[0], { extraAdmin: "private" });
  const { digest: __, ...rest2 } = leaked;
  leaked.digest = runtimeRevision(rest2);
  expect(verifyRichNativePreview(leaked)).toBeNull();
});
it("rejects external source and missing/unapproved media rather than silently publishing incomplete preview", async () => {
  const s = source();
  const layer = s.designs[0].payload.templates[0].layers.find(
    (l: { type: string }) => l.type === "image",
  );
  layer.url = "https://example.invalid/private.png";
  expect((await prepareRichNativePreview({ ...s, product })).ok).toBe(false);
  const missing = source();
  missing.execute.mockImplementation(async (sql: string, values: unknown[]) => {
    if (sql.includes("OCTET_LENGTH")) return [[]];
    return s.execute(sql, values);
  });
  // Separate simple design with explicit private image URL: nonexistent DB asset.
  const design = {
    id: 1,
    payload: {
      id: 1,
      name: "Missing media",
      width: 500,
      high: 500,
      templates: [
        {
          id: 1,
          tid: 1,
          name: "Template",
          layers: [
            {
              id: 1,
              layer_id: 1,
              type: "image",
              title: "Image",
              pid: 0,
              url: "/api/customization/media/missing",
              tools: { left: 50, top: 50, width: 100, height: 100 },
              property: { individuation_image: { option: 0 } },
            },
          ],
        },
      ],
    },
  };
  expect(
    (await prepareRichNativePreview({ connection: missing.connection, product, designs: [design] }))
      .ok,
  ).toBe(false);
});
