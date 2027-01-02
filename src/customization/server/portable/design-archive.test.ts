import { expect, it, vi } from "vite-plus/test";
import { strToU8, zipSync } from "fflate";
import type { State } from "@pod/server/seed";
import type { StateMedia } from "@pod/server/store";
import {
  exportDesignArchive,
  exportDesignArchiveDownload,
  importDesignArchive,
} from "./design-archive";
import { designDigest, readDesignZip, writeDesignZip } from "./design-zip";

type Fixture = { state: State; media: Map<string, { mime: string; bytes: Buffer }> };
const current = vi.hoisted(() => ({ database: undefined as Fixture | undefined }));
vi.mock("@pod/server/store", () => ({
  async accessState<T>(
    write: boolean,
    readOrWrite: (state: State, media: StateMedia) => T | Promise<T>,
  ) {
    const db = current.database;
    if (!db) throw Error("Expected fixture database");
    const state = structuredClone(db.state);
    const files = new Map(db.media);
    const result = await readOrWrite(state, {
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
            (entry) =>
              entry.sha256 === sha256 &&
              entry.mime === file.mime &&
              entry.bytes === file.bytes.length,
          )
            ? [{ media_key, sha256 }]
            : [];
        }),
    });
    if (write) current.database = { state, media: files };
    return result;
  },
}));

const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2E0AAAAASUVORK5CYII=",
  "base64",
);
const image = "/api/customization/media/source-image";
function source(): Fixture {
  const layer = {
    layer_id: 7,
    type: "image",
    url: image,
    tools: { grouped_reposition: { 12: { left: 4 } } },
    property: {
      clipartGroup: { group: { valueCategoryId: 11, valueDefaultGroup: 12, valueDefault: 13 } },
    },
  };
  return {
    state: {
      nextId: 30,
      records: {
        custom_template: [
          {
            id: 1,
            name: "Fixture design",
            width: 300,
            high: 300,
            preview_image: image,
            templates: [
              { tid: 1, layers: [layer] },
              { tid: 2, layers: [layer] },
            ],
          },
        ],
        custom_cli_part_category: [
          { id: 11, pid: 0, name: "Group" },
          { id: 12, pid: 11, name: "Assets" },
        ],
        custom_resource_relation: [{ id: 13, relation_id: 12, name: "Picture", image }],
      },
    },
    media: new Map([["source-image", { mime: "image/png", bytes: png }]]),
  };
}

function destination(): Fixture {
  return {
    state: {
      nextId: 100,
      records: {
        custom_cli_part_category: [{ id: 41, name: "Group", pid: 0 }],
        custom_resource_relation: [{ id: 42, name: "Different", relation_id: 41, image }],
      },
    },
    media: new Map([["existing-image", { mime: "image/png", bytes: png }]]),
  };
}

it("exports the saved name from the same immutable ZIP snapshot without changing the byte API", async () => {
  const db = source();
  db.state.records.custom_template[0].name = "中文设计 / 夏天 🎉";
  current.database = db;
  const named = await exportDesignArchiveDownload(1);
  expect(named.name).toBe("中文设计 / 夏天 🎉");
  const archive = readDesignZip(named.bytes);
  expect(JSON.parse(archive.manifest).design.name).toBe(named.name);
  expect(readDesignZip(await exportDesignArchive(1)).manifest).toBe(archive.manifest);
  expect(current.database).toEqual(db);
});

it("round-trips multiple templates and shared resources, reuses bytes, and preserves same-name different content", async () => {
  current.database = source();
  const zip = await exportDesignArchive(1);
  expect(readDesignZip(zip).assets.size).toBe(1);
  const original = destination();
  current.database = original;
  const { manifest, assets } = readDesignZip(zip);
  const legacy = JSON.parse(manifest);
  expect(legacy.design).not.toHaveProperty("category_id");
  legacy.design.category_id = 987;
  const result = await importDesignArchive(writeDesignZip(JSON.stringify(legacy), assets));
  expect(result.status).toBe("imported");
  const imported = current.database;
  expect(imported?.media.size).toBe(1);
  expect(imported?.state.records.custom_cli_part_category).toEqual([
    { id: 41, name: "Group", pid: 0 },
    { id: 100, name: "Group", pid: 0 },
    { id: 101, name: "Assets", pid: 100 },
  ]);
  expect(imported?.state.records.custom_resource_relation).toMatchObject([
    { id: 42, name: "Different", image },
    {
      id: 102,
      name: "Picture",
      relation_id: 101,
      image: "/api/customization/media/existing-image",
    },
  ]);
  const record = imported?.state.records.custom_template[0];
  expect(record).not.toHaveProperty("category_id");
  expect(record).toMatchObject({ id: result.id, status: "0", publish: false });
  expect(record?.templates).toMatchObject(
    [1, 2].map((tid) => ({
      tid,
      layers: [
        {
          layer_id: 7,
          url: "/api/customization/media/existing-image",
          tools: { grouped_reposition: { 101: { left: 4 } } },
          property: {
            clipartGroup: {
              group: { valueCategoryId: 100, valueDefaultGroup: 101, valueDefault: 102 },
            },
          },
        },
      ],
    })),
  );
  const duplicate = await importDesignArchive(zip);
  expect(duplicate.status).toBe("imported");
  expect(duplicate.id).not.toBe(result.id);
  expect(current.database?.media).toEqual(imported?.media);
  expect(current.database?.state.records.custom_cli_part_category).toEqual(
    imported?.state.records.custom_cli_part_category,
  );
  expect(current.database?.state.records.custom_resource_relation).toEqual(
    imported?.state.records.custom_resource_relation,
  );
  expect(current.database?.state.records.custom_template).toHaveLength(2);
  expect(current.database?.state.records.custom_template[1].name).toBe(record?.name + " (2)");
});

it("rolls back staged records and media when a referenced option is missing", async () => {
  current.database = source();
  const { manifest, assets } = readDesignZip(await exportDesignArchive(1));
  const invalid = JSON.parse(manifest);
  invalid.options = [];
  const before = destination();
  before.media.clear();
  current.database = before;
  await expect(
    importDesignArchive(writeDesignZip(JSON.stringify(invalid), assets)),
  ).rejects.toThrow();
  expect(current.database).toBe(before);
});

it("rejects untrusted media and malformed, compressed, or unsupported ZIP entries", async () => {
  const original = source();
  original.state.records.media = [{ id: 90, key: "source-image", upload_scope: "storefront" }];
  current.database = original;
  await expect(exportDesignArchive(1)).rejects.toThrow("不可导出");
  expect(() => readDesignZip(strToU8("partial"))).toThrow();
  expect(() =>
    readDesignZip(zipSync({ "manifest.json": strToU8("test") }, { level: 1 })),
  ).toThrow();
  expect(() => readDesignZip(zipSync({ "extra.txt": strToU8("test") }, { level: 0 }))).toThrow();
});
