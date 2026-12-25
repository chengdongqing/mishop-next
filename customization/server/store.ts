import "server-only";
import type { RowDataPacket } from "mysql2/promise";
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
  fn: (state: State) => T,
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
    const value = fn(state);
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
export async function putMedia(key: string, mime: string, bytes: Buffer) {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(key) || !mime || mime.length > 128)
    throw new Error("Customization media key or MIME invalid");
  await getDatabase().$client.execute(
    "INSERT INTO customization_media(media_key,mime,bytes) VALUES(?,?,?)",
    [key, mime, bytes],
  );
}

export async function getMedia(
  key: string,
): Promise<{ mime: string; bytes: Uint8Array } | undefined> {
  if (!/^[a-zA-Z0-9_-]{1,128}$/.test(key)) return;
  const [rows] = await getDatabase().$client.execute<MediaRow[]>(
    "SELECT mime,bytes FROM customization_media WHERE media_key=?",
    [key],
  );
  const row = rows[0];
  return row ? { mime: row.mime, bytes: row.bytes } : undefined;
}
