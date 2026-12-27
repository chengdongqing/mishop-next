import { createHash } from "node:crypto";
import { DatabaseSync } from "node:sqlite";
import { lstatSync } from "node:fs";
import { isAbsolute } from "node:path";
import type { PoolConnection, RowDataPacket, ResultSetHeader } from "mysql2/promise";

const COLLECTIONS = [
  "custom_category",
  "custom_template",
  "custom_plan_image",
  "custom_font",
  "custom_cli_part_category",
  "custom_color_category",
  "custom_multicolor_category",
  "custom_font_category",
  "custom_additional_options",
  "custom_additional_products",
  "custom_map_styles",
  "custom_resource_relation",
] as const;
const CATEGORY_COLLECTIONS = COLLECTIONS.filter(
  (v) =>
    (v !== "custom_category" && v.endsWith("_category")) ||
    ["custom_additional_options", "custom_additional_products", "custom_map_styles"].includes(v),
);
const MAX_ID = 4294967295,
  MAX_ROWS = 100_000,
  MAX_DOCUMENT_BYTES = 16 * 1024 * 1024,
  MAX_JSON_TOTAL = 128 * 1024 * 1024,
  MAX_MEDIA_BYTES = 32 * 1024 * 1024,
  MAX_MEDIA_TOTAL = 1024 * 1024 * 1024,
  MAX_MEDIA = 5000;
const SAFE_KEY = /^[A-Za-z0-9_-]{1,128}$/;
const HASH = /^[a-f0-9]{64}$/;
const MIME = new Set([
  "image/png",
  "image/jpeg",
  "image/webp",
  "image/gif",
  "font/woff",
  "font/woff2",
  "font/ttf",
  "font/otf",
]);
type Data = Record<string, unknown>;
export type MigrationRecord = { collection: string; id: number; payload: Data };
export type MigrationMedia = { key: string; mime: string; bytes: number; sha256: string };
type Issue = { code: string; collection?: string; id?: number };
export interface MigrationPlan {
  records: MigrationRecord[];
  media: MigrationMedia[];
  nextId: number;
  report: {
    version: 1;
    mode: "design-library-only";
    digest: string;
    counts: Record<string, number>;
    excluded: Record<string, number>;
    drafted: number;
    rewrittenUrls: number;
    mediaBytes: number;
    mediaCount: number;
    blockerCount: number;
    blockers: Issue[];
  };
}
const digest = (value: string | Uint8Array) => createHash("sha256").update(value).digest("hex");
const validId = (v: unknown): v is number =>
  typeof v === "number" && Number.isSafeInteger(v) && v > 0 && v < MAX_ID;
function obj(v: unknown): Data {
  if (!v || typeof v !== "object" || Array.isArray(v)) throw Error("invalid object");
  return v as Data;
}
function canonical(v: unknown, depth = 0): unknown {
  if (depth > 80) throw Error("legacy record nesting exceeds limit");
  if (
    v === null ||
    typeof v === "boolean" ||
    typeof v === "string" ||
    (typeof v === "number" && Number.isFinite(v))
  )
    return v;
  if (Array.isArray(v)) return v.map((x) => canonical(x, depth + 1));
  const value = obj(v),
    keys = Object.keys(value).sort();
  if (keys.some((k) => ["__proto__", "constructor", "prototype"].includes(k)))
    throw Error("unsafe legacy object field");
  return Object.fromEntries(keys.map((k) => [k, canonical(value[k], depth + 1)]));
}
const canonicalJson = (v: unknown) => JSON.stringify(canonical(v));
function parsed(payload: string, id: number): Data {
  if (Buffer.byteLength(payload) > MAX_DOCUMENT_BYTES)
    throw Error("legacy record exceeds size limit");
  const result = obj(JSON.parse(payload));
  if (result.id !== id) throw Error("legacy record ID mismatch");
  return obj(canonical(result));
}
const assetField = (key: string) =>
  /(?:url|image|thumbnail|preview|fontfile|snapshot|src|href|img_pool|images|imagepool)$/i.test(
    key,
  );
const mediaRoute =
  /^\/api\/(?:customization\/media|customization\/v1\/assets|media|v1\/assets)\/([A-Za-z0-9_-]{1,128})$/;
const googleRoute =
  /^\/api\/(?:customization\/google-font|customization\/v1\/fonts\/google\/assets|google-font|v1\/fonts\/google\/assets)\/([a-f0-9]{64})$/;
const localStatic = /^\/pod-(?:demo|assets|shapes|upload|fonts)\/[A-Za-z0-9._/-]+$/;
function positiveRef(value: unknown) {
  return (
    (typeof value === "number" || typeof value === "string") &&
    Number.isSafeInteger(Number(value)) &&
    Number(value) > 0
  );
}
type StoredRow = { collection: string; id: number; payload: string };
type MediaRow = { key: string; mime: string; bytes: Uint8Array };
function imageMime(bytes: Buffer) {
  if (bytes.subarray(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])))
    return "image/png";
  if (bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255) return "image/jpeg";
  if (bytes.toString("ascii", 0, 4) === "RIFF" && bytes.toString("ascii", 8, 12) === "WEBP")
    return "image/webp";
  if (bytes.toString("ascii", 0, 3) === "GIF") return "image/gif";
  const tag = bytes.toString("ascii", 0, 4);
  if (tag === "wOFF" || tag === "wOF2") return tag === "wOFF" ? "font/woff" : "font/woff2";
  if (tag === "OTTO") return "font/otf";
  if (bytes[0] === 0 && bytes[1] === 1 && bytes[2] === 0 && bytes[3] === 0) return "font/ttf";
  return "";
}
/** Opens pre-existing SQLite only, holds one consistent read transaction, never
 * initializes or upgrades source schema. Source transaction stays pinned during apply. */
export async function withLegacyPodSnapshot<T>(
  path: string,
  fn: (db: DatabaseSync) => Promise<T> | T,
): Promise<T> {
  if (!isAbsolute(path) || !lstatSync(path).isFile())
    throw Error("source must be an existing absolute SQLite file");
  const db = new DatabaseSync(path, { readOnly: true });
  try {
    db.exec("PRAGMA query_only=ON; PRAGMA busy_timeout=5000; BEGIN");
    const required = ["pod_meta", "pod_records", "pod_media"];
    const tables = db
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name IN (?,?,?)")
      .all(...required);
    if (tables.length !== required.length) throw Error("unsupported legacy SQLite schema");
    const value = await fn(db);
    db.exec("COMMIT");
    return value;
  } catch (error) {
    try {
      db.exec("ROLLBACK");
    } catch {}
    throw error;
  } finally {
    db.close();
  }
}
export function buildLegacyPodPlan(db: DatabaseSync): MigrationPlan {
  const counts: Record<string, number> = {},
    excluded: Record<string, number> = {};
  const records: MigrationRecord[] = [],
    media: MigrationMedia[] = [];
  const blockers: Issue[] = [];
  let blockerCount = 0,
    drafted = 0,
    rewrittenUrls = 0,
    mediaBytes = 0,
    jsonBytes = 0;
  const block = (code: string, row?: { collection: string; id: number }) => {
    blockerCount++;
    if (blockers.length < 200)
      blockers.push({ code, ...(row ? { collection: row.collection, id: row.id } : {}) });
  };
  const meta = db.prepare("SELECT next_id FROM pod_meta WHERE id=1").get() as
    | { next_id: number }
    | undefined;
  if (!meta || !validId(meta.next_id)) throw Error("invalid legacy next ID");
  const stats = db
    .prepare("SELECT collection,COUNT(*) AS count FROM pod_records GROUP BY collection")
    .all() as Array<{ collection: string; count: number }>;
  for (const s of stats)
    if (
      !COLLECTIONS.includes(s.collection as (typeof COLLECTIONS)[number]) &&
      s.collection !== "media"
    )
      excluded[s.collection] = s.count;
  const selectedCount = stats
    .filter((s) => COLLECTIONS.includes(s.collection as (typeof COLLECTIONS)[number]))
    .reduce((n, s) => n + s.count, 0);
  if (selectedCount > MAX_ROWS) throw Error("too many legacy records");
  const source = db
    .prepare(
      "SELECT collection,id,payload FROM pod_records WHERE collection IN (" +
        COLLECTIONS.map(() => "?").join(",") +
        ") ORDER BY collection,id",
    )
    .iterate(...COLLECTIONS) as Iterable<StoredRow>;
  const refs = new Set<string>();
  const assetRewrite = (
    value: unknown,
    key: string,
    row: { collection: string; id: number },
  ): unknown => {
    if (typeof value === "string") {
      const m = mediaRoute.exec(value),
        g = googleRoute.exec(value);
      if (m) {
        refs.add(m[1]);
        const next = "/api/customization/media/" + m[1];
        if (next !== value) rewrittenUrls++;
        return next;
      }
      if (g) {
        refs.add("google-font-" + g[1]);
        const next = "/api/customization/google-font/" + g[1];
        if (next !== value) rewrittenUrls++;
        return next;
      }
      // Export is now a named RPC returning document content, not a stored asset URL.
      if (
        /^\/api\/(?:customization\/)?(?:export\/\d+|v1\/artworks\/\d+\/export\/file)$/.test(value)
      ) {
        block("retired-artwork-export-reference", row);
      }
      if (assetField(key) && value) {
        // No remote URL, blob URL, unknown local API path, raw SVG or executable data is promoted.
        if (
          /^(?:https?:|blob:|javascript:|data:)/i.test(value) &&
          !/^data:image\/(?:png|jpeg|webp|gif);base64,[A-Za-z0-9+/=]+$/.test(value)
        )
          block("unapproved-asset-reference", row);
        if (value.startsWith("/api/") && !localStatic.test(value))
          block("unrecognized-local-api-reference", row);
        if (
          value.startsWith("/pod-") &&
          (!localStatic.test(value) || value.includes("..") || value.includes("//"))
        )
          block("invalid-bundled-asset-path", row);
      }
      return value;
    }
    if (Array.isArray(value)) return value.map((item) => assetRewrite(item, key, row));
    if (value && typeof value === "object") {
      return Object.fromEntries(
        Object.entries(obj(value)).map(([k, v]) => {
          if (
            /^(?:product_id|productId|sku_id|skuId|product_sku_id|productSkuId)$/.test(k) &&
            positiveRef(v)
          )
            block("legacy-product-reference-needs-host-mapping", row);
          return [k, assetRewrite(v, k, row)];
        }),
      );
    }
    return value;
  };
  for (const r of source) {
    if (!validId(r.id) || typeof r.payload !== "string")
      throw Error("invalid legacy ID or payload");
    jsonBytes += Buffer.byteLength(r.payload);
    if (jsonBytes > MAX_JSON_TOTAL) throw Error("legacy design JSON total exceeds limit");
    const rewritten = obj(assetRewrite(parsed(r.payload, r.id), "", r));
    if (r.collection === "custom_template") {
      if (rewritten.publish !== false || rewritten.status !== "0" || rewritten.update === true)
        drafted++;
      rewritten.publish = false;
      rewritten.status = "0";
      rewritten.update = false;
    }
    counts[r.collection] = (counts[r.collection] ?? 0) + 1;
    records.push({ collection: r.collection, id: r.id, payload: rewritten });
  }
  const categories = new Set(
    records
      .filter((r) =>
        CATEGORY_COLLECTIONS.includes(r.collection as (typeof CATEGORY_COLLECTIONS)[number]),
      )
      .map((r) => r.id),
  );
  const byCollection = new Map<string, Set<number>>();
  for (const r of records) {
    let set = byCollection.get(r.collection);
    if (!set) {
      set = new Set();
      byCollection.set(r.collection, set);
    }
    set.add(r.id);
  }
  for (const r of records) {
    if (
      r.collection === "custom_template" &&
      positiveRef(r.payload.category_id) &&
      !byCollection.get("custom_category")?.has(Number(r.payload.category_id))
    )
      block("missing-artwork-category", r);
    if (
      (r.collection === "custom_category" ||
        CATEGORY_COLLECTIONS.includes(r.collection as (typeof CATEGORY_COLLECTIONS)[number])) &&
      positiveRef(r.payload.pid) &&
      !byCollection.get(r.collection)?.has(Number(r.payload.pid))
    )
      block("missing-parent-category", r);
    if (
      r.collection === "custom_resource_relation" &&
      (!positiveRef(r.payload.relation_id) || !categories.has(Number(r.payload.relation_id)))
    )
      block("missing-resource-category", r);
    if (r.collection === "custom_resource_relation" && r.payload.type === "product")
      block("legacy-product-option-needs-host-mapping", r);
  }
  // Media rows belonging to actual migrated design resources only; do not
  // inspect unrelated/order media bytes. Record metadata is filtered by key.
  const mediaRows = db.prepare(
    "SELECT collection,id,payload FROM pod_records WHERE collection='media' AND json_extract(payload,'$.key')=? ORDER BY id",
  );
  if (refs.size > MAX_MEDIA) throw Error("too many referenced media blobs");
  const sizeQuery = db.prepare("SELECT mime,length(bytes) AS size FROM pod_media WHERE key=?");
  const blobQuery = db.prepare("SELECT key,mime,bytes FROM pod_media WHERE key=?");
  for (const key of [...refs].sort()) {
    if (!SAFE_KEY.test(key)) {
      block("invalid-media-key");
      continue;
    }
    const info = sizeQuery.get(key) as { mime: string; size: number } | undefined;
    if (!info) {
      block("missing-referenced-media");
      continue;
    }
    if (
      !Number.isSafeInteger(info.size) ||
      info.size <= 0 ||
      info.size > MAX_MEDIA_BYTES ||
      mediaBytes + info.size > MAX_MEDIA_TOTAL ||
      !MIME.has(info.mime)
    ) {
      block("invalid-or-oversized-media");
      continue;
    }
    const data = blobQuery.get(key) as MediaRow | undefined;
    if (!data) {
      block("missing-referenced-media");
      continue;
    }
    const bytes = Buffer.from(data.bytes),
      sha256 = digest(bytes);
    if (
      bytes.length !== info.size ||
      data.mime !== info.mime ||
      imageMime(bytes) !== data.mime ||
      (HASH.test(key) && sha256 !== key)
    ) {
      block("media-digest-or-mime-mismatch");
      continue;
    }
    mediaBytes += bytes.length;
    media.push({ key, mime: data.mime, bytes: bytes.length, sha256 });
    for (const r of mediaRows.all(key) as StoredRow[]) {
      if (!validId(r.id)) throw Error("invalid media record ID");
      if (records.length >= MAX_ROWS) throw Error("too many legacy records");
      jsonBytes += Buffer.byteLength(r.payload);
      if (jsonBytes > MAX_JSON_TOTAL) throw Error("legacy JSON exceeds limit");
      const payload = parsed(r.payload, r.id);
      if (payload.key !== key || (payload.mime !== undefined && payload.mime !== data.mime)) {
        block("media-metadata-mismatch", r);
        continue;
      }
      records.push({ collection: "media", id: r.id, payload });
      counts.media = (counts.media ?? 0) + 1;
    }
  }
  const totalMediaRecords = stats.find((s) => s.collection === "media")?.count ?? 0;
  excluded.media = totalMediaRecords - (counts.media ?? 0);
  records.sort((a, b) => a.collection.localeCompare(b.collection) || a.id - b.id);
  const maxId = records.reduce((n, r) => Math.max(n, r.id), 0),
    nextId = Math.max(meta.next_id, maxId + 1);
  if (!validId(nextId)) throw Error("legacy next ID exhausted");
  const planDigest = digest(
    canonicalJson({ version: 1, nextId, records, media, blockerCount, blockers }),
  );
  return {
    records,
    media,
    nextId,
    report: {
      version: 1,
      mode: "design-library-only",
      digest: planDigest,
      counts,
      excluded,
      drafted,
      rewrittenUrls,
      mediaBytes,
      mediaCount: media.length,
      blockerCount,
      blockers,
    },
  };
}
function readMedia(db: DatabaseSync, media: MigrationMedia): Buffer {
  const r = db.prepare("SELECT key,mime,bytes FROM pod_media WHERE key=?").get(media.key) as
    | MediaRow
    | undefined;
  if (!r || r.mime !== media.mime) throw Error("source media changed");
  const bytes = Buffer.from(r.bytes);
  if (bytes.length !== media.bytes || digest(bytes) !== media.sha256)
    throw Error("source media changed");
  return bytes;
}
type TargetMeta = RowDataPacket & { next_id: number };
type TargetMedia = RowDataPacket & { mime: string; size: number; sha256: string };
type TargetRecord = RowDataPacket & { collection: string; id: number; payload: unknown };
/** No replace/upsert. Require empty native record namespace, lock ID allocator,
 * reuse only byte-identical immutable media, commit all changes atomically. */
export async function applyLegacyPodPlan(
  connection: PoolConnection,
  db: DatabaseSync,
  plan: MigrationPlan,
  expectedDigest: string,
) {
  if (plan.report.blockerCount || expectedDigest !== plan.report.digest)
    throw Error("migration blockers or dry-run digest mismatch");
  await connection.beginTransaction();
  try {
    const [meta] = await connection.execute<TargetMeta[]>(
      "SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE",
    );
    if (meta.length !== 1 || !validId(meta[0].next_id))
      throw Error("target customization schema not ready");
    const [existing] = await connection.execute<(RowDataPacket & { count: number })[]>(
      "SELECT COUNT(*) AS count FROM customization_records",
    );
    if (Number(existing[0]?.count) !== 0)
      throw Error("target customization record namespace is not empty; migration refused");
    let reusedMedia = 0;
    for (const media of plan.media) {
      const [found] = await connection.execute<TargetMedia[]>(
        "SELECT mime,OCTET_LENGTH(bytes) AS size,SHA2(bytes,256) AS sha256 FROM customization_media WHERE media_key=? FOR UPDATE",
        [media.key],
      );
      if (found.length) {
        const r = found[0];
        if (r.mime !== media.mime || Number(r.size) !== media.bytes || r.sha256 !== media.sha256)
          throw Error("target media collision; migration refused");
        reusedMedia++;
        continue;
      }
      await connection.execute<ResultSetHeader>(
        "INSERT INTO customization_media(media_key,mime,bytes) VALUES (?,?,?)",
        [media.key, media.mime, readMedia(db, media)],
      );
      const [verified] = await connection.execute<TargetMedia[]>(
        "SELECT mime,OCTET_LENGTH(bytes) AS size,SHA2(bytes,256) AS sha256 FROM customization_media WHERE media_key=?",
        [media.key],
      );
      if (
        verified.length !== 1 ||
        verified[0].mime !== media.mime ||
        Number(verified[0].size) !== media.bytes ||
        verified[0].sha256 !== media.sha256
      )
        throw Error("target media readback mismatch");
    }
    for (const r of plan.records)
      await connection.execute<ResultSetHeader>(
        "INSERT INTO customization_records(collection,id,payload) VALUES (?,?,?)",
        [r.collection, r.id, JSON.stringify(r.payload)],
      );
    const [readback] = await connection.execute<TargetRecord[]>(
      "SELECT collection,id,payload FROM customization_records ORDER BY collection,id",
    );
    const expected = new Map(
      plan.records.map((r) => [r.collection + ":" + r.id, canonicalJson(r.payload)]),
    );
    if (
      readback.length !== expected.size ||
      readback.some(
        (r) =>
          expected.get(r.collection + ":" + r.id) !==
          canonicalJson(typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload),
      )
    )
      throw Error("target record readback mismatch");
    const nextId = Math.max(meta[0].next_id, plan.nextId);
    if (nextId !== meta[0].next_id) {
      const [change] = await connection.execute<ResultSetHeader>(
        "UPDATE customization_meta SET next_id=? WHERE id=1 AND next_id=?",
        [nextId, meta[0].next_id],
      );
      if (change.affectedRows !== 1) throw Error("target allocator CAS failure");
    }
    await connection.commit();
    return {
      records: plan.records.length,
      mediaInserted: plan.media.length - reusedMedia,
      reusedMedia,
      nextId,
    };
  } catch (error) {
    await connection.rollback();
    throw error;
  }
}
