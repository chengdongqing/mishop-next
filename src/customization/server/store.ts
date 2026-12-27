import "server-only";
import type { Pool, PoolConnection, RowDataPacket } from "mysql2/promise";
import { getDatabase } from "@/infrastructure/database";
import type { Row, State } from "./seed";

/** Relational record envelope; flexible design/layer configuration remains JSON. */
type StoredRecord = { collection: string; id: number; payload: string | Row };
type ChangeSet = {
  upserts: StoredRecord[];
  removals: { collection: string; id: number }[];
};
function assemble(nextId: number, entries: StoredRecord[]): State {
  const records: Record<string, Row[]> = {};
  for (const entry of entries) {
    const row =
      typeof entry.payload === "string"
        ? (JSON.parse(entry.payload) as Row)
        : structuredClone(entry.payload);
    (records[entry.collection] ??= []).push(row);
  }
  return { nextId, records };
}
function diff(before: StoredRecord[], state: State): ChangeSet {
  const old = new Map(
    before.map((r) => [
      r.collection + ":" + r.id,
      typeof r.payload === "string" ? r.payload : JSON.stringify(r.payload),
    ]),
  );
  const upserts: StoredRecord[] = [];
  for (const [collection, rows] of Object.entries(state.records)) {
    for (const row of rows) {
      const key = collection + ":" + row.id,
        payload = JSON.stringify(row);
      if (old.get(key) !== payload) upserts.push({ collection, id: row.id, payload });
      old.delete(key);
    }
  }
  const removals = [...old.keys()].map((k) => {
    const i = k.lastIndexOf(":");
    return { collection: k.slice(0, i), id: Number(k.slice(i + 1)) };
  });
  return { upserts, removals };
}

type MetaRow = RowDataPacket & { next_id: number };
type RecordRow = RowDataPacket & StoredRecord;
type MediaRow = RowDataPacket & { mime: string; bytes: Buffer };
type Media = { mime: string; bytes: Uint8Array };
type MediaConnection = Pick<Pool | PoolConnection, "execute">;
type MediaFingerprint = { mime: string; bytes: number; sha256: string };
type MatchedMedia = { media_key: string; sha256: string };
export interface StateMedia {
  get(key: string, maxBytes?: number): Promise<Media | undefined>;
  match(assets: readonly MediaFingerprint[]): Promise<MatchedMedia[]>;
  put(key: string, mime: string, bytes: Buffer): Promise<void>;
}

const MAX_ID = 4_294_967_295;

function checkedId(value: number) {
  if (!Number.isSafeInteger(value) || value < 1 || value > MAX_ID)
    throw new Error("Customization identifier out of range");
}

/**
 * Use MiShop's single existing MySQL pool. Migration 027 is applied by a
 * reviewed deployment, never on demand by the application. No SQLite or
 * PostgreSQL fallback, no automatic sample seed and no host order mutations.
 */
export async function accessState<T>(
  write: boolean,
  fn: (state: State, media: StateMedia) => T | Promise<T>,
  collections?: readonly string[],
): Promise<T> {
  const conn = await getDatabase().$client.getConnection();
  try {
    // Only the next transaction receives this isolation setting; a pooled
    // connection must not leak changed settings into other MiShop queries.
    await conn.query("SET TRANSACTION ISOLATION LEVEL REPEATABLE READ");
    await conn.beginTransaction();
    const [meta] = await conn.execute<MetaRow[]>(
      write
        ? "SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE"
        : "SELECT next_id FROM customization_meta WHERE id=1",
    );
    if (meta.length !== 1) throw new Error("Customization storage migration 027 required");
    const nextId = meta[0].next_id;
    checkedId(nextId);
    const [before] = collections?.length
      ? await conn.execute<RecordRow[]>(
          "SELECT collection,id,payload FROM customization_records WHERE collection IN (" +
            collections.map(() => "?").join(",") +
            ") ORDER BY collection,id",
          [...collections],
        )
      : await conn.execute<RecordRow[]>(
          "SELECT collection,id,payload FROM customization_records ORDER BY collection,id",
        );
    const state = assemble(nextId, before);
    // Media referenced by the design can share the exact record transaction.
    // The callback may read a repeatable snapshot or write both atomically.
    const value = await fn(state, {
      get: (key, maxBytes) => readMedia(conn, key, maxBytes),
      match: async (assets) => {
        if (!assets.length) return [];
        const tuples = assets.map(() => "(?,?,?)").join(",");
        const [matches] = await conn.execute<(RowDataPacket & MatchedMedia)[]>(
          "SELECT media_key,SHA2(bytes,256) AS sha256 FROM customization_media " +
            "WHERE (mime,OCTET_LENGTH(bytes),SHA2(bytes,256)) IN (" +
            tuples +
            ") ORDER BY media_key",
          assets.flatMap((asset) => [asset.mime, asset.bytes, asset.sha256]),
        );
        return matches;
      },
      put: async (key, mime, bytes) => {
        if (!write) throw new Error("Read-only customization transaction");
        await insertMedia(conn, key, mime, bytes);
      },
    });
    if (write) {
      checkedId(state.nextId);
      if (state.nextId < nextId)
        throw new Error("Customization identifier counter cannot decrease");
      const changes = diff(before, state);
      for (const row of changes.removals)
        await conn.execute("DELETE FROM customization_records WHERE collection=? AND id=?", [
          row.collection,
          row.id,
        ]);
      for (const row of changes.upserts) {
        checkedId(row.id);
        if (!/^[a-zA-Z0-9_]{1,96}$/.test(row.collection))
          throw new Error("Customization collection name invalid");
        await conn.execute(
          "INSERT INTO customization_records(collection,id,payload) VALUES(?,?,?) AS incoming ON DUPLICATE KEY UPDATE payload=incoming.payload",
          [row.collection, row.id, row.payload],
        );
      }
      if (state.nextId !== nextId)
        await conn.execute("UPDATE customization_meta SET next_id=? WHERE id=1", [state.nextId]);
    }
    await conn.commit();
    return value;
  } catch (error) {
    await conn.rollback().catch(() => {});
    throw error;
  } finally {
    conn.release();
  }
}
async function insertMedia(db: MediaConnection, key: string, mime: string, bytes: Buffer) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(key) || !mime || mime.length > 128)
    throw new Error("Customization media key or MIME invalid");
  await db.execute("INSERT INTO customization_media(media_key,mime,bytes) VALUES(?,?,?)", [
    key,
    mime,
    bytes,
  ]);
}

async function readMedia(
  db: MediaConnection,
  key: string,
  maxBytes?: number,
): Promise<Media | undefined> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(key)) return;
  const [rows] = await db.execute<MediaRow[]>(
    maxBytes === undefined
      ? "SELECT mime,bytes FROM customization_media WHERE media_key=?"
      : "SELECT mime,bytes FROM customization_media WHERE media_key=? AND OCTET_LENGTH(bytes)<=?",
    maxBytes === undefined ? [key] : [key, maxBytes],
  );
  const row = rows[0];
  return row ? { mime: row.mime, bytes: row.bytes } : undefined;
}

export function putMedia(key: string, mime: string, bytes: Buffer) {
  return insertMedia(getDatabase().$client, key, mime, bytes);
}

export function getMedia(key: string) {
  return readMedia(getDatabase().$client, key);
}
