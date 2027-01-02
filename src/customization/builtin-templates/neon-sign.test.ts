import { readFileSync } from "node:fs";
import { expect, it, vi } from "vite-plus/test";
import type { State } from "@pod/server/seed";
import type { StateMedia } from "@pod/server/store";
import { exportDesignArchive, importDesignArchive } from "@pod/server/portable/design-archive";
import { designDigest, readDesignZip } from "@pod/server/portable/design-zip";
import type { IArtworkLayer } from "@pod/types/artwork";
import { neonSignDesign } from "../../../scripts/pod-templates/neon-sign-design";

type Fixture = { state: State; media: Map<string, { mime: string; bytes: Buffer }> };
const fixture = vi.hoisted(() => ({ db: undefined as Fixture | undefined }));
// Run the real importer/exporter against an isolated in-memory state, never
// the user's database or media store.
vi.mock("@pod/server/store", () => ({
  async accessState<T>(
    write: boolean,
    operation: (state: State, media: StateMedia) => T | Promise<T>,
  ) {
    const current = fixture.db;
    if (!current) throw new Error("Unexpected database access");
    const state = structuredClone(current.state);
    const media = new Map(current.media);
    const result = await operation(state, {
      get: async (key, max) => {
        const file = media.get(key);
        return file && (max === undefined || file.bytes.length <= max) ? file : undefined;
      },
      put: async (key, mime, bytes) => {
        media.set(key, { mime, bytes });
      },
      match: async (assets) =>
        [...media].flatMap(([media_key, file]) => {
          const sha256 = designDigest(file.bytes);
          return assets.some(
            (asset) =>
              asset.sha256 === sha256 &&
              asset.mime === file.mime &&
              asset.bytes === file.bytes.length,
          )
            ? [{ media_key, sha256 }]
            : [];
        }),
    });
    if (write) fixture.db = { state, media };
    return result;
  },
}));

it("imports the editable neon sign, verifies assets, preserves direct animation and round-trips", async () => {
  const zip = readFileSync(new URL("./neon-sign.zip", import.meta.url));
  const preview = readFileSync(
    new URL("../../../public/pod-templates/neon-sign.webp", import.meta.url),
  );
  const { manifest, assets } = readDesignZip(zip);
  const parsed = JSON.parse(manifest);
  expect(parsed.kind).toBe("mishop.design-archive");
  expect(parsed.version).toBe(1);
  expect(parsed.design.templates).toEqual(neonSignDesign().templates);
  expect(assets.size).toBe(4);
  expect(assets.get("assets/" + designDigest(preview))).toEqual(new Uint8Array(preview));
  expect(parsed.assets).toContainEqual(
    expect.objectContaining({
      ref: parsed.design.preview_image,
      sha256: designDigest(preview),
      mime: "image/webp",
    }),
  );

  fixture.db = { state: { nextId: 1, records: {} }, media: new Map() };
  const result = await importDesignArchive(zip);
  expect(result.status).toBe("imported");
  const record = fixture.db.state.records.custom_template[0];
  expect(record).toMatchObject({
    id: result.id,
    publish: false,
    status: "0",
    width: 1000,
    high: 1000,
  });
  expect(record.preview_image).toBe("/api/customization/media/" + designDigest(preview));
  const layers: IArtworkLayer[] = record.templates[0].layers;
  expect(layers).toHaveLength(26);
  expect(layers.every((layer) => layer.visible && layer.selectable)).toBe(true);
  expect(layers.filter((layer) => layer.type === "image")).toHaveLength(1);
  expect(layers.filter((layer) => layer.type === "neon").map((layer) => layer.tools.text)).toEqual([
    "AFTER",
    "HOURS",
    "OPEN LATE",
  ]);
  expect(
    layers.find((layer) => layer.tools.text === "OPEN LATE")?.property.neon?.colorCategory,
  ).toBe(18);
  expect(layers.find((layer) => layer.tools.text === "AFTER")?.property.neon?.colorCategory).toBe(
    16,
  );
  expect(layers.find((layer) => layer.tools.text === "HOURS")?.property.neon?.colorCategory).toBe(
    20,
  );
  expect(
    layers.find((layer) => layer.tools.text === "HOURS")?.property.neon?.colors,
  ).toContainEqual(
    expect.objectContaining({
      id: 20,
      name: "Neon Flow",
      thumb_image_url: "/pod-assets/neon/spectrum.svg",
    }),
  );
  expect(layers.find((layer) => layer.tools.curveEnable)?.tools.fill).toContain(",");
  expect(layers.find((layer) => layer.tools.material)?.tools.material?.finish).toBe("gold");
  const duplicate = await importDesignArchive(zip);
  expect(duplicate.status).toBe("imported");
  expect(duplicate.id).not.toBe(result.id);
  // A genuine export can fetch all assets from the isolated store.
  const exported = readDesignZip(await exportDesignArchive(result.id));
  expect(exported.assets.size).toBe(4);
  expect(JSON.parse(exported.manifest).design.templates[0].layers).toEqual(layers);
});
