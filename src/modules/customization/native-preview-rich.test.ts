import { it, expect, vi } from "vite-plus/test";
import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import type { Row } from "@pod/server/seed";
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
    new URL("../../../docs/examples/pod-runtime-rich-fixture.json", import.meta.url),
    "utf8",
  ),
);
const original = fixture.campaign.products[0].printAreas[0].artwork;
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2E0AAAAASUVORK5CYII=",
  "base64",
);
const product = { id: 154, name: "Synthetic host product" };
function source(legacyDimensions = false) {
  const artwork = JSON.parse(
    JSON.stringify(original).replaceAll("/api/media/", "/api/customization/media/"),
  );
  if (legacyDimensions) {
    const primary = "/api/customization/media/" + createHash("sha256").update(png).digest("hex");
    const option = artwork.resources
      .find((r: Row) => r.id === 201)
      .list.find((o: Row) => o.id === 204);
    Object.assign(option, { image: primary, image_url: primary, width: "100", height: "100" });
  }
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
it("preserves advanced text material and lighting in the public snapshot and client campaign", async () => {
  const s = source();
  const text = s.designs[0].payload.templates[0].layers.find(
    (l: { type: string }) => l.type === "text",
  );
  const lighting = { angle: 130, power: 68, elevation: 35 };
  for (const finish of ["deboss", "gold", "silver", "laser", "emboss"]) {
    const configured = {
      finish,
      intensity: 81,
      depth: 62,
      texture: 27,
      roughness: 15,
      color: "#632f17",
      lighting,
    };
    text.tools.material = { ...configured, privateNote: "not for buyer" };
    const prepared = await prepareRichNativePreview({ ...s, product });
    if (!prepared.ok) throw Error(prepared.message);
    const snapshot = prepared.snapshot;
    expect(verifyRichNativePreview(snapshot)).toEqual(snapshot);
    const publicLayer = snapshot.designs[0].document.templates[0].layers as {
      type: string;
      tools: { material?: unknown };
    }[];
    expect(publicLayer.find((l) => l.type === "text")?.tools.material).toEqual(configured);
    const client = richNativeClientData(snapshot, 3);
    const clientLayer = client.campaign.products[0].printAreas[0].artwork!.document.templates[0]
      .layers as typeof publicLayer;
    expect(clientLayer.find((l) => l.type === "text")?.tools.material).toEqual(configured);
    expect(JSON.stringify(client)).not.toContain("privateNote");
  }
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

it("returns the concrete safe unsupported buyer-upload reason, not a generic preview failure", async () => {
  const s = source();
  const image = s.designs[0].payload.templates[0].layers.find(
    (l: { type: string }) => l.type === "image",
  );
  image.property.individuation_image.option = 3;
  const result = await prepareRichNativePreview({ ...s, product });
  expect(result).toEqual({
    ok: false,
    message: "运行时预览暂不支持此上传方式、地图或外部图片服务",
  });
});

it("prepares the actual rich native campaign with explicitly supported direct/crop/reposition buyer upload", async () => {
  for (const type of [1, 2, 3]) {
    const s = source();
    const image = s.designs[0].payload.templates[0].layers.find(
      (l: { type: string }) => l.type === "image",
    );
    image.property.individuation_image.option = 3;
    Object.assign(image.property, { imageUpload: { type, requiredOn: true } });
    const prepared = await prepareRichNativePreview({ ...s, product });
    expect(prepared.ok).toBe(true);
    if (!prepared.ok) throw Error(prepared.message);
    const uploadId = "ab".repeat(16);
    const placement = { left: -12.5, top: 5, width: 120.25, height: 120.25, angle: -17.5 };
    const answer = type === 3 ? { uploadId, placement } : { uploadId };
    const selection = {
      version: 1,
      campaignId: 154,
      podProductId: 154,
      designRevision: prepared.snapshot.digest,
      designs: [
        {
          artworkId: original.id,
          templateId: 1,
          answers: [
            { layerId: 2, layerType: "option", value: { id: 101 } },
            { layerId: 3, layerType: "image", value: answer },
          ],
        },
      ],
    };
    expect(
      validateRichNativeSelection(prepared.snapshot, selection).designs[0].answers[1].value,
    ).toEqual(answer);
    for (const value of [
      {},
      { uploadId: "bad" },
      type === 3 ? { uploadId } : { uploadId, placement },
      { placement },
      { uploadId, placement: { ...placement, width: 0 } },
      { uploadId, placement: { ...placement, angle: 361 } },
      { uploadId, placement: { ...placement, top: 1e8 } },
      { uploadId, placement: { ...placement, src: "data:image/png;base64,AAAA" } },
      { uploadId, url: "https://untrusted.example/file" },
    ]) {
      const changed = structuredClone(selection);
      Object.assign(changed.designs[0].answers[1], { value });
      expect(() => validateRichNativeSelection(prepared.snapshot, changed)).toThrow();
    }
  }
});

it("clears only imported placeholder category covers and textual additional-option metadata", async () => {
  const placeholder = "/pod-assets/teeinblue-import-placeholder.svg";
  const s = source();
  // Source fixture mock captures resource records; mutate the rows used to resolve category metadata.
  const execute = s.execute;
  s.connection.execute = (async (sql: string, values: unknown[]) => {
    const result = await execute(sql, values);
    if (sql.includes("collection IN") || sql.includes("collection='custom_resource_relation'")) {
      for (const row of result[0] as Row[]) {
        if (row.collection === "custom_additional_options") {
          row.payload = {
            ...row.payload,
            type: "3",
            thumb_image: placeholder,
            thumb_image_url: placeholder,
          };
        } else if (
          row.collection === "custom_resource_relation" &&
          row.payload.type === "addition"
        ) {
          row.payload = {
            ...row.payload,
            image: placeholder,
            image_url: placeholder,
            thumb_image: placeholder,
          };
        }
      }
    }
    return result;
  }) as unknown as PoolConnection["execute"];
  const prepared = await prepareRichNativePreview({ ...s, product });
  expect(prepared.ok).toBe(true);
  if (!prepared.ok) throw Error(prepared.message);
  expect(JSON.stringify(prepared.snapshot)).not.toContain(placeholder);
  expect(verifyRichNativePreview(prepared.snapshot)).not.toBeNull();
  const real = source();
  real.designs[0].payload.templates[0].layers.find((l: Row) => l.type === "image").url =
    placeholder;
  const result = await prepareRichNativePreview({ ...real, product });
  expect(result.ok).toBe(false);
  if (!result.ok) expect(result.message).toContain("设计含未授权资源或仍为导入占位图");
});

it("keeps older conservative published preview usable, without allowing false capability claims", async () => {
  const prepared = await prepareRichNativePreview({ ...source(), product });
  expect(prepared.ok).toBe(true);
  if (!prepared.ok) throw Error(prepared.message);
  const { digest: _, ...payload } = prepared.snapshot;
  const old = { ...payload, validationAvailable: false };
  expect(verifyRichNativePreview({ ...old, digest: runtimeRevision(old) })).not.toBeNull();
  const invalid = structuredClone(payload);
  const layer = invalid.designs[0].document.templates[0].layers as Row[];
  const text = layer.find((l) => l.type === "text");
  if (!text) throw Error("Missing text layer in fixture");
  text.property.individuation_text.inputType = 3;
  expect(verifyRichNativePreview({ ...invalid, digest: runtimeRevision(invalid) })).toBeNull();
});

it("publishes supported fee schedule, rejects foreign option and invalid authored money", async () => {
  const feeSource = () => {
    const s = source(),
      t = s.designs[0].payload.templates[0];
    t.custom_price = 2.5;
    const text = t.layers.find((l: Row) => l.type === "text");
    Object.assign(text.property.individuation_text, {
      priceOn: true,
      characterFreeLimit: 2,
      characterPrice: "0.50",
    });
    const option = t.layers.find((l: Row) => l.type === "option");
    Object.assign(option.property.base_option, {
      priceOn: true,
      price: { value: [{ id: 101, price: "1.25" }] },
    });
    return { ...s, t, option };
  };
  const valid = feeSource();
  const prepared = await prepareRichNativePreview({ ...valid, product });
  expect(prepared.ok).toBe(true);
  if (!prepared.ok) throw Error(prepared.message);
  expect(verifyRichNativePreview(prepared.snapshot)).not.toBeNull();
  for (const wrong of [
    { id: 999999, price: "1.25" },
    { id: 101, price: "-0.20" },
    { id: 101, price: "1.234" },
  ]) {
    const s = feeSource();
    s.option.property.base_option.price.value = [wrong];
    expect((await prepareRichNativePreview({ ...s, product })).ok).toBe(false);
  }
  const badTemplate = feeSource();
  badTemplate.t.custom_price = -1;
  expect((await prepareRichNativePreview({ ...badTemplate, product })).ok).toBe(false);
});

it("freezes actual primary raster dimensions of legacy imported options without mutating source declarations", async () => {
  const s = source(true);
  const prepared = await prepareRichNativePreview({ ...s, product });
  if (!prepared.ok) throw Error(prepared.message);
  const options = prepared.snapshot.designs[0].resources.find((c) => c.id === 201)?.list;
  expect(options).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: 204, width: "1", height: "1" })]),
  );
  expect(verifyRichNativePreview(prepared.snapshot)).toEqual(prepared.snapshot);
  const regular = await prepareRichNativePreview({ ...source(), product });
  if (!regular.ok) throw Error(regular.message);
  const unchanged = regular.snapshot.designs[0].resources.find((c) => c.id === 201)?.list;
  expect(unchanged).toEqual(
    expect.arrayContaining([expect.objectContaining({ id: 204, width: "128", height: "128" })]),
  );
});

it("retains the unified independent and global shadow configuration in published preview", async () => {
  const s = source();
  const layer = s.designs[0].payload.templates[0].layers.find(
    (l: { type: string }) => l.type === "text",
  );
  const values = {
    shadowEnabled: true,
    shadowColor: "#123456",
    shadowBlur: 5,
    shadowFollowLight: false,
    shadowDistance: 30,
    shadowLighting: { angle: 120, elevation: 55, power: 90, distance: 24 },
  };
  Object.assign(layer.tools, values);
  const prepared = await prepareRichNativePreview({ ...s, product });
  if (!prepared.ok) throw Error(prepared.message);
  const content = prepared.snapshot.designs[0].document.templates[0] as unknown as {
    layers: { id: number; tools: unknown }[];
  };
  expect(content.layers.find((item) => item.id === layer.id)?.tools).toMatchObject(values);
  expect(verifyRichNativePreview(prepared.snapshot)).toEqual(prepared.snapshot);
});
