/** Local-only repair for older imports which registered category font files but
 * omitted reusable custom_font records. Dry-run by default; --apply inserts
 * only independently verified local media references and never modifies files. */
import { config } from "dotenv";
import mysql, { type RowDataPacket } from "mysql2/promise";
import type { State, Row } from "../src/customization/server/seed.ts";
import {
  registerImportedFonts,
  verifiedImportedFontUrls,
} from "../src/customization/server/imports/font-library-registration.ts";

config({ path: ".env.local", quiet: true });
const url = new URL(process.env.DATABASE_URL || "");
if (!["localhost", "127.0.0.1", "::1"].includes(url.hostname))
  throw Error("This repair is only allowed against the local development database");
const apply = process.argv.includes("--apply");
const conn = await mysql.createConnection(url.toString());
try {
  await conn.beginTransaction();
  const [meta] = await conn.query<(RowDataPacket & { next_id: number })[]>(
    "SELECT next_id FROM customization_meta WHERE id=1" + (apply ? " FOR UPDATE" : ""),
  );
  if (meta.length !== 1 || !Number.isSafeInteger(meta[0].next_id))
    throw Error("Customization metadata is invalid");
  const [records] = await conn.query<
    (RowDataPacket & { collection: string; payload: Row | string })[]
  >(
    "SELECT collection,payload FROM customization_records WHERE collection IN ('custom_font','custom_font_category','custom_resource_relation','media')",
  );
  const state: State = { nextId: meta[0].next_id, records: {} };
  for (const row of records)
    (state.records[row.collection] ??= []).push(
      typeof row.payload === "string" ? JSON.parse(row.payload) : row.payload,
    );
  const verified = verifiedImportedFontUrls(state);
  const keys = [...verified].map((v) => v.split("/").at(-1));
  const [binaries] = keys.length
    ? await conn.query<(RowDataPacket & { media_key: string; mime: string })[]>(
        "SELECT media_key,mime FROM customization_media WHERE media_key IN (?) AND mime IN ('font/woff2','font/woff','font/otf','font/ttf')",
        [keys],
      )
    : [[]];
  const actual = new Set(binaries.map((row) => "/api/customization/media/" + row.media_key));
  for (const value of verified) if (!actual.has(value)) verified.delete(value);
  const existing = new Set((state.records.custom_font ?? []).map((r) => Number(r.id)));
  const added = registerImportedFonts(
    state,
    (state.records.custom_font_category ?? []).map((r) => Number(r.id)),
    [],
    verified,
  );
  const newFonts = (state.records.custom_font ?? []).filter((r) => !existing.has(Number(r.id)));
  if (newFonts.length !== added) throw Error("Unexpected repair count");
  console.log({ priorFonts: existing.size, categoryFilesToRegister: added, apply });
  if (apply) {
    for (const row of newFonts)
      await conn.execute(
        "INSERT INTO customization_records(collection,id,payload) VALUES ('custom_font',?,?)",
        [row.id, JSON.stringify(row)],
      );
    if (added)
      await conn.execute("UPDATE customization_meta SET next_id=? WHERE id=1", [state.nextId]);
    await conn.commit();
    const [verify] = await conn.query(
      "SELECT COUNT(*) AS total FROM customization_records WHERE collection='custom_font'",
    );
    console.log("Verified font library:", verify);
  } else await conn.rollback();
} catch (error) {
  await conn.rollback();
  throw error;
} finally {
  await conn.end();
}
