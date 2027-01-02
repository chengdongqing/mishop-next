import { expect, it, vi } from "vite-plus/test";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import mysql, { type Pool } from "mysql2/promise";
import sharp from "sharp";
import type { State } from "@pod/server/seed";
import type { StateMedia } from "@pod/server/store";
import { exportDesignArchiveDownload, importDesignArchive } from "./design-archive";
import { designDigest, readDesignZip } from "./design-zip";

type Fixture = { state: State; media: Map<string, { mime: string; bytes: Buffer }> };
const context = vi.hoisted(() => ({
  pool: undefined as Pool | undefined,
  memory: undefined as Fixture | undefined,
}));

// The explicit generator uses the real exporter and storage read transaction.
vi.mock("server-only", () => ({}));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({
    $client: {
      async getConnection() {
        if (!context.pool) throw new Error("No local database authorized");
        const connection = await context.pool.getConnection();
        return {
          async query(sql: string) {
            if (sql !== "SET TRANSACTION ISOLATION LEVEL REPEATABLE READ")
              throw new Error("Only read transaction configuration is allowed");
            await connection.query(sql);
            return connection.query("SET TRANSACTION READ ONLY");
          },
          beginTransaction: () => connection.beginTransaction(),
          execute(sql: string, params?: (string | number | Buffer | null)[]) {
            if (!/^SELECT\s/i.test(sql) || /FOR UPDATE|;|\bINTO\b/i.test(sql))
              throw new Error("Database access is read-only");
            // Exporter's linked resource collections are retained; unrelated
            // designs are never fetched by this local generator.
            if (
              sql.startsWith(
                "SELECT collection,id,payload FROM customization_records WHERE collection IN (",
              )
            ) {
              sql = sql.replace(
                " ORDER BY collection,id",
                " AND (collection <> 'custom_template' OR id = 928) ORDER BY collection,id",
              );
            }
            return connection.execute(sql, params);
          },
          commit: () => connection.commit(),
          rollback: () => connection.rollback(),
          release: () => connection.release(),
        };
      },
    },
  }),
}));

vi.mock("@pod/server/store", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@pod/server/store")>();
  return {
    ...actual,
    async accessState<T>(
      write: boolean,
      fn: (state: State, media: StateMedia) => T | Promise<T>,
      collections?: readonly string[],
    ) {
      if (!context.memory) {
        if (write) throw Error("Never write to the source database");
        return actual.accessState(false, fn, collections);
      }
      const state = structuredClone(context.memory.state);
      const files = new Map(context.memory.media);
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
              (a) => a.sha256 === sha256 && a.mime === file.mime && a.bytes === file.bytes.length,
            )
              ? [{ media_key, sha256 }]
              : [];
          }),
      });
      if (write) context.memory = { state, media: files };
      return result;
    },
  };
});

const zipPath = join(process.cwd(), "src/customization/builtin-templates/wallet-craft.zip");
const thumbnailPath = join(process.cwd(), "public/pod-templates/wallet-craft.webp");
const templateNames = ["钱包刻字"];
const finishes = [
  "deboss",
  "gold",
  "silver",
  "laser",
  "emboss",
  "brushed",
  "titanium",
  "holographic",
];
type ArchiveManifest = {
  design: {
    name: string;
    width: number;
    high: number;
    preview_image?: string;
    thumb_image?: string;
    plan_config: Record<string, unknown>;
    templates: {
      name: string;
      thumb_image?: string;
      layers: {
        type: string;
        url?: string;
        tools: { fontFamily?: string; text?: string; material?: { finish: string } };
      }[];
    }[];
  };
  categories: { collection: string; row: { id: number } }[];
  options: { id: number; material: { finish: string } }[];
  assets: { ref: string; sha256: string; mime: string; bytes: number }[];
};
function parse(input: Uint8Array) {
  const contents = readDesignZip(input);
  const manifest = JSON.parse(contents.manifest) as ArchiveManifest;
  return { manifest, contents };
}
async function verifyImport(input: Uint8Array) {
  const { manifest, contents } = parse(input);
  expect(manifest.design.name).toBe("钱包刻字 · 工艺样例");
  expect(manifest.design.width).toBe(1440);
  expect(manifest.design.high).toBe(1000);
  expect(manifest.design.templates.map((t) => t.name)).toEqual(templateNames);
  const backgrounds = manifest.design.templates.map(
    (t) => t.layers.find((l) => l.type === "image")?.url,
  );
  expect(backgrounds.every(Boolean)).toBe(true);
  expect(new Set(backgrounds).size).toBe(1);
  expect(manifest.design.plan_config).not.toHaveProperty("materialPresets");
  expect(manifest.options.map((item) => item.material.finish)).toEqual(finishes);
  expect(manifest.categories[0].collection).toBe("custom_material_category");
  expect(
    manifest.design.templates.map(
      (t) => t.layers.find((l) => l.type === "text")?.tools.material?.finish,
    ),
  ).toEqual(["deboss"]);
  for (const ref of backgrounds) {
    const asset = manifest.assets.find((a) => a.ref === ref);
    expect(asset).toBeDefined();
    expect(contents.assets.get("assets/" + asset!.sha256)?.length).toBe(asset!.bytes);
  }
  context.memory = { state: { nextId: 100, records: {} }, media: new Map() };
  const result = await importDesignArchive(input);
  expect(result.status).toBe("imported");
  const imported = context.memory.state.records.custom_template?.find((r) => r.id === result.id);
  expect(imported?.name).toBe(manifest.design.name);
  expect(imported?.publish).toBe(false);
  expect(imported?.templates.map((t: { name: string }) => t.name)).toEqual(templateNames);
  const importedCategory = context.memory.state.records.custom_material_category![0];
  const importedOptions = context.memory.state.records.custom_resource_relation!;
  expect(importedOptions).toHaveLength(8);
  const text = imported!.templates[0].layers.find(
    (layer: { type: string }) => layer.type === "text",
  );
  expect(text.property.individuation_text).toMatchObject({
    inputMaterialChangeOn: true,
    inputColorChangeOn: false,
    materialSelectCategory: { value: importedCategory.id, selectID: importedOptions[0].id },
  });
  const importedLayers = imported!.templates.map(
    (t: ArchiveManifest["design"]["templates"][number]) =>
      t.layers.find((l) => l.type === "text")!.tools,
  );
  expect(importedLayers).toEqual(
    manifest.design.templates.map((t) => t.layers.find((l) => l.type === "text")!.tools),
  );
  const importedBackgrounds = imported!.templates.map(
    (t: ArchiveManifest["design"]["templates"][number]) =>
      t.layers.find((l) => l.type === "image")!.url,
  );
  for (let i = 0; i < backgrounds.length; i++) {
    const fingerprint = manifest.assets.find((a) => a.ref === backgrounds[i])!;
    const importedKey = importedBackgrounds[i]!.split("/").pop()!;
    expect(designDigest(context.memory.media.get(importedKey)!.bytes)).toBe(fingerprint.sha256);
  }
  const duplicate = await importDesignArchive(input);
  expect(duplicate.status).toBe("imported");
  expect(duplicate.id).not.toBe(result.id);
  expect(context.memory!.state.records.custom_material_category).toHaveLength(1);
  expect(context.memory!.state.records.custom_resource_relation).toHaveLength(8);
  return { manifest, contents };
}

it.skipIf(process.env.MISHOP_GENERATE_WALLET_TEMPLATE !== "1")(
  "explicitly regenerates the wallet example from the local read-only source database",
  async () => {
    const dotenv = await import("dotenv");
    dotenv.config({ path: ".env.local", quiet: true });
    const url = new URL(process.env.DATABASE_URL!);
    if (url.protocol !== "mysql:" || !["localhost", "127.0.0.1"].includes(url.hostname))
      throw new Error("Wallet generation requires a local MySQL database");
    context.pool = mysql.createPool({ uri: url.href, connectionLimit: 1 });
    context.memory = undefined;
    try {
      const result = await exportDesignArchiveDownload(928);
      const { manifest, contents } = await verifyImport(result.bytes);
      await mkdir(join(process.cwd(), "src/customization/builtin-templates"), { recursive: true });
      await mkdir(join(process.cwd(), "public/pod-templates"), { recursive: true });
      await writeFile(zipPath, result.bytes);
      // Follow this read-only export with scripts/generate-wallet-craft-cover.ts
      // to render the editable document and replace ONLY its derived previews.
      console.log(
        "Wallet archive:",
        result.bytes.length,
        "bytes",
        manifest.assets.length,
        "asset refs",
        contents.assets.size,
        "unique assets",
      );
    } finally {
      await context.pool.end();
      context.pool = undefined;
      context.memory = undefined;
    }
  },
  120_000,
);

it.skipIf(process.env.MISHOP_GENERATE_WALLET_TEMPLATE === "1")(
  "imports the bundled wallet archive into isolated memory with one template and eight shared material resources and real previews",
  async () => {
    const { manifest, contents } = await verifyImport(await readFile(zipPath));
    const thumb = manifest.assets.find((asset) => asset.ref === manifest.design.thumb_image);
    const preview = manifest.assets.find((asset) => asset.ref === manifest.design.preview_image);
    expect(thumb?.mime).toBe("image/webp");
    expect(preview?.mime).toBe("image/webp");
    expect(designDigest(await readFile(thumbnailPath))).toBe(thumb?.sha256);
    for (const template of manifest.design.templates) {
      const ref = template.thumb_image;
      const source = template.layers.find((layer) => layer.type === "image")?.url;
      expect(ref).not.toBe(source);
      const asset = manifest.assets.find((entry) => entry.ref === ref);
      expect(asset?.mime).toBe("image/webp");
      expect(contents.assets.get("assets/" + asset?.sha256)).toBeDefined();
    }
    const thumbnail = await sharp(await readFile(thumbnailPath)).metadata();
    expect(thumbnail.format).toBe("webp");
    expect(thumbnail.width).toBeGreaterThan(100);
    expect(thumbnail.height).toBeGreaterThan(100);
  },
);
