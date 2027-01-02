import { expect, it, vi } from "vite-plus/test";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import sharp from "sharp";
import type { State } from "@pod/server/seed";
import type { StateMedia } from "@pod/server/store";
import { designTemplates } from "@pod/contracts/api/design-archive";
import { importDesignArchive } from "./design-archive";
import { designDigest, readDesignZip } from "./design-zip";

type Fixture = { state: State; media: Map<string, { mime: string; bytes: Buffer }> };
const current = vi.hoisted(() => ({ database: undefined as Fixture | undefined }));
vi.mock("@pod/server/store", () => ({
  async accessState<T>(write: boolean, fn: (state: State, media: StateMedia) => T | Promise<T>) {
    const db = current.database;
    if (!db) throw Error("Expected isolated template fixture database");
    const state = structuredClone(db.state),
      files = new Map(db.media);
    const result = await fn(state, {
      get: async (key, max) => {
        const file = files.get(key);
        return file && (max === undefined || file.bytes.length <= max) ? file : undefined;
      },
      put: async (key, mime, bytes) => {
        files.set(key, { mime, bytes });
      },
      match: async (assets) =>
        [...files].flatMap(([media_key, file]) => {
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
    if (write) current.database = { state, media: files };
    return result;
  },
}));

it.each(designTemplates)(
  "imports $slug from its protected bundled archive and validates its artwork preview",
  async ({ slug }) => {
    const [bytes, preview] = await Promise.all([
      readFile(join(process.cwd(), "src/customization/builtin-templates", slug + ".zip")),
      readFile(join(process.cwd(), "public/pod-templates", slug + ".webp")),
    ]);
    const metadata = await sharp(preview).metadata();
    expect(metadata.format).toBe("webp");
    expect(metadata.width).toBeGreaterThanOrEqual(300);
    expect(metadata.height).toBeGreaterThanOrEqual(300);
    const archive = readDesignZip(bytes);
    const manifest = JSON.parse(archive.manifest);
    expect(manifest.kind).toBe("mishop.design-archive");
    expect(manifest.version).toBe(1);
    expect(manifest.design.templates.length).toBeGreaterThan(0);
    if (slug === "wallet-craft") expect(manifest.design.templates).toHaveLength(1);
    const paths = new Set<string>();
    for (const item of manifest.assets) {
      const path = "assets/" + item.sha256;
      paths.add(path);
      const asset = archive.assets.get(path);
      expect(asset).toBeDefined();
      expect(asset!.length).toBe(item.bytes);
      expect(designDigest(asset!)).toBe(item.sha256);
    }
    expect(archive.assets.size).toBe(paths.size);
    current.database = { state: { nextId: 1_000_000, records: {} }, media: new Map() };
    const result = await importDesignArchive(bytes);
    expect(result.status).toBe("imported");
    const imported = current.database.state.records.custom_template.find(
      (row) => Number(row.id) === result.id,
    );
    expect(imported).toMatchObject({
      name: manifest.design.name,
      width: manifest.design.width,
      high: manifest.design.high,
      publish: false,
      status: "0",
    });
    expect(
      imported!.templates.map((template: { layers: { type: string; layer_id: number }[] }) =>
        template.layers.map(({ type, layer_id }) => ({ type, layer_id })),
      ),
    ).toEqual(
      manifest.design.templates.map((template: { layers: { type: string; layer_id: number }[] }) =>
        template.layers.map(({ type, layer_id }) => ({ type, layer_id })),
      ),
    );
    const types = new Set(
      imported!.templates.flatMap((template: { layers: { type: string }[] }) =>
        template.layers.map((layer) => layer.type),
      ),
    );
    if (slug === "type-calendar") {
      expect([...types]).toEqual(
        expect.arrayContaining(["text", "paragraph", "calendar", "color"]),
      );
      const layers = imported!.templates[0].layers;
      expect(
        layers.some((layer: { tools: { curveEnable?: boolean } }) => layer.tools.curveEnable),
      ).toBe(true);
      expect(
        layers.some((layer: { tools: { fill?: string } }) => layer.tools.fill?.includes(",")),
      ).toBe(true);
    }
    const duplicate = await importDesignArchive(bytes);
    expect(duplicate.status).toBe("imported");
    expect(duplicate.id).not.toBe(result.id);
  },
);
