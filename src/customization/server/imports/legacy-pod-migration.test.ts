import { it, expect, vi } from "vite-plus/test";
import { DatabaseSync } from "node:sqlite";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import type { PoolConnection } from "mysql2/promise";
import {
  applyLegacyPodPlan,
  buildLegacyPodPlan,
  withLegacyPodSnapshot,
} from "./legacy-pod-migration";
const sha = (b: Buffer) => createHash("sha256").update(b).digest("hex");
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2E0AAAAASUVORK5CYII=",
  "base64",
);
const font = Buffer.alloc(48);
font.write("wOF2");
font.writeUInt32BE(font.length, 8);
font.writeUInt16BE(1, 12);
function fixture() {
  const root = mkdtempSync(join(tmpdir(), "legacy-pod-migration-")),
    path = join(root, "pod.sqlite");
  const db = new DatabaseSync(path);
  db.exec(
    "CREATE TABLE pod_meta(id INTEGER PRIMARY KEY,next_id INTEGER);INSERT INTO pod_meta VALUES(1,100);CREATE TABLE pod_records(collection TEXT,id INTEGER,payload TEXT,PRIMARY KEY(collection,id));CREATE TABLE pod_media(key TEXT PRIMARY KEY,mime TEXT,bytes BLOB)",
  );
  const row = (collection: string, id: number, value: object) =>
    db
      .prepare("INSERT INTO pod_records VALUES(?,?,?)")
      .run(collection, id, JSON.stringify({ id, ...value }));
  const key = sha(png),
    google = "a".repeat(64),
    unrelated = "buyer-photo-byte";
  const blob = (key: string, mime: string, bytes: Buffer) =>
    db.prepare("INSERT INTO pod_media VALUES(?,?,?)").run(key, mime, bytes);
  row("custom_category", 1, { name: "Synthetic", pid: 0 });
  row("custom_template", 2, {
    name: "Design",
    category_id: 1,
    publish: true,
    status: "1",
    update: true,
    preview_image: "/api/media/" + key,
    templates: [
      {
        id: 1,
        tid: 1,
        name: "Template",
        layers: [
          {
            id: 1,
            layer_id: 1,
            tools: { fontUrl: "/api/google-font/" + google },
            property: { clipartGroup: { group: { valueCategoryId: 3 } } },
          },
        ],
      },
    ],
  });
  row("custom_cli_part_category", 3, { pid: 0, name: "Parent" });
  row("custom_cli_part_category", 4, { pid: 3, name: "Child" });
  row("custom_resource_relation", 5, {
    relation_id: 4,
    type: "image",
    image_url: "/api/v1/assets/" + key,
  });
  row("media", 6, { key, mime: "image/png", name: "synthetic.png" });
  row("media", 7, { key: unrelated, mime: "image/png", name: "exclude" });
  row("product", 8, { name: "legacy product" });
  row("custom_activity", 9, { name: "legacy campaign" });
  row("orders", 10, { name: "legacy buyer order" });
  row("teeinblue_import_jobs", 11, { name: "legacy provenance" });
  blob(key, "image/png", png);
  blob("google-font-" + google, "font/woff2", font);
  blob(unrelated, "image/png", png);
  db.close();
  return { root, path, key, google, unrelated };
}
function fakeConnection(collision = false) {
  const rows = new Map<string, { collection: string; id: number; payload: unknown }>(),
    media = new Map<string, { mime: string; bytes: Buffer }>();
  let nextId = 1;
  const beginTransaction = vi.fn(async () => {}),
    commit = vi.fn(async () => {}),
    rollback = vi.fn(async () => {});
  const execute = vi.fn(async (sql: string, values: unknown[] = []) => {
    if (sql.includes("SELECT next_id")) return [[{ next_id: nextId }]];
    if (sql.includes("COUNT(*)")) return [[{ count: collision ? 1 : rows.size }]];
    if (sql.includes("SELECT mime,OCTET_LENGTH")) {
      const r = media.get(String(values[0]));
      return [r ? [{ mime: r.mime, size: r.bytes.length, sha256: sha(r.bytes) }] : []];
    }
    if (sql.startsWith("INSERT INTO customization_media")) {
      const [key, mime, bytes] = values as [string, string, Buffer];
      media.set(key, { mime, bytes });
      return [{ affectedRows: 1 }];
    }
    if (sql.startsWith("INSERT INTO customization_records")) {
      const [collection, id, payload] = values as [string, number, string];
      rows.set(collection + ":" + id, { collection, id, payload: JSON.parse(payload) });
      return [{ affectedRows: 1 }];
    }
    if (sql.includes("SELECT collection,id,payload")) return [[...rows.values()]];
    if (sql.startsWith("UPDATE customization_meta")) {
      nextId = Number(values[0]);
      return [{ affectedRows: 1 }];
    }
    throw Error("unexpected SQL");
  });
  return {
    connection: { beginTransaction, commit, rollback, execute } as unknown as PoolConnection,
    rows,
    media,
    beginTransaction,
    commit,
    rollback,
    execute,
  };
}
it("read-only source plan preserves IDs and exact referenced media, drafts designs, excludes all commerce and unrelated buyer media", async () => {
  const f = fixture();
  try {
    await withLegacyPodSnapshot(f.path, async (db) => {
      const plan = buildLegacyPodPlan(db);
      expect(plan.report.blockerCount).toBe(0);
      expect(plan.report.excluded).toMatchObject({
        product: 1,
        custom_activity: 1,
        orders: 1,
        teeinblue_import_jobs: 1,
        media: 1,
      });
      expect(plan.records.map((r) => r.id).sort((a, b) => a - b)).toEqual([2, 3, 4, 5, 6]);
      expect(plan.report.drafted).toBe(1);
      expect(plan.nextId).toBe(100);
      const art = plan.records.find((r) => r.id === 2)!.payload;
      expect(art).not.toHaveProperty("category_id");
      expect(art).toMatchObject({
        publish: false,
        status: "0",
        update: false,
        preview_image: "/api/customization/media/" + f.key,
      });
      expect(JSON.stringify(art)).toContain("/api/customization/google-font/" + f.google);
      expect(plan.media.map((m) => m.key).sort()).toEqual(
        [f.key, "google-font-" + f.google].sort(),
      );
      expect(buildLegacyPodPlan(db).report.digest).toBe(plan.report.digest);
      expect(() => db.exec("DELETE FROM pod_records")).toThrow();
      const target = fakeConnection();
      const result = await applyLegacyPodPlan(target.connection, db, plan, plan.report.digest);
      expect(result).toEqual({ records: 5, mediaInserted: 2, reusedMedia: 0, nextId: 100 });
      expect(target.commit).toHaveBeenCalledTimes(1);
      expect(target.media.get(f.key)?.bytes).toEqual(png);
      expect(target.media.get("google-font-" + f.google)?.bytes).toEqual(font);
      expect(target.media.has(f.unrelated)).toBe(false);
      expect(
        [...target.rows.values()].some((r) =>
          ["product", "custom_activity", "orders"].includes(r.collection),
        ),
      ).toBe(false);
      const conflict = fakeConnection(true);
      await expect(
        applyLegacyPodPlan(conflict.connection, db, plan, plan.report.digest),
      ).rejects.toThrow("not empty");
      expect(conflict.rollback).toHaveBeenCalledTimes(1);
      expect(conflict.rows.size).toBe(0);
      await expect(applyLegacyPodPlan(target.connection, db, plan, "wrong")).rejects.toThrow(
        "digest",
      );
    });
    const source = new DatabaseSync(f.path, { readOnly: true });
    try {
      expect(
        JSON.parse(
          String(
            source
              .prepare(
                "SELECT payload FROM pod_records WHERE collection='custom_template' AND id=2",
              )
              .get()!.payload,
          ),
        ).publish,
      ).toBe(true);
    } finally {
      source.close();
    }
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});
it("fails closed for missing/corrupt referenced media and unmapped legacy product reference", async () => {
  const f = fixture();
  try {
    const db = new DatabaseSync(f.path);
    db.prepare("DELETE FROM pod_media WHERE key=?").run("google-font-" + f.google);
    db.exec(
      "UPDATE pod_records SET payload=json_set(payload,'$.product_id',8) WHERE collection='custom_resource_relation'",
    );
    db.close();
    await withLegacyPodSnapshot(f.path, async (db) => {
      const plan = buildLegacyPodPlan(db);
      expect(plan.report.blockerCount).toBe(2);
      expect(plan.report.blockers.map((b) => b.code)).toContain("missing-referenced-media");
      expect(plan.report.blockers.map((b) => b.code)).toContain(
        "legacy-product-reference-needs-host-mapping",
      );
      const target = fakeConnection();
      await expect(
        applyLegacyPodPlan(target.connection, db, plan, plan.report.digest),
      ).rejects.toThrow();
      expect(target.beginTransaction).not.toHaveBeenCalled();
    });
  } finally {
    rmSync(f.root, { recursive: true, force: true });
  }
});
