/** Test-only direct fixture reads/seeding. Never available to browser/client. */
import mysql, { type RowDataPacket } from "mysql2/promise";
async function connection() {
  const raw = process.env.EMPTY_CHECKOUT_DATABASE_URL;
  if (process.env.MISHOP_NATIVE_TEST !== "1" || !raw)
    throw Error("Requires isolated native fixture");
  const url = new URL(raw);
  if (
    url.protocol !== "mysql:" ||
    url.hostname !== "127.0.0.1" ||
    url.pathname !== "/mishop_test" ||
    !url.port ||
    url.port === "3306"
  )
    throw Error("Refusing non-fixture DB");
  return mysql.createConnection(raw);
}
export async function fixtureRecords(collection: string, id?: number) {
  const db = await connection();
  try {
    const [rows] = await db.execute<
      (RowDataPacket & { payload: Record<string, unknown> | string })[]
    >(
      "SELECT payload FROM customization_records WHERE collection=?" +
        (id === undefined ? "" : " AND id=?") +
        " ORDER BY id",
      id === undefined ? [collection] : [collection, id],
    );
    return rows.map((r) => (typeof r.payload === "string" ? JSON.parse(r.payload) : r.payload));
  } finally {
    await db.end();
  }
}
export async function fixtureUploadUrl(name: string) {
  const row = (await fixtureRecords("media")).filter((r) => r.name === name).at(-1);
  if (!row || row.upload_scope !== "admin" || !/^[a-zA-Z0-9_-]{1,128}$/.test(row.key))
    throw Error("Expected committed authenticated upload");
  return "/api/customization/media/" + row.key;
}
export async function seedFixtureArtwork(input: {
  name: string;
  categoryId: number;
  width: number;
  height: number;
  style: string;
  document: { version: number; templates: unknown[] };
}) {
  if (!/^Synthetic|^Selection render isolation synthetic/.test(input.name))
    throw Error("Synthetic design only");
  const db = await connection();
  try {
    await db.beginTransaction();
    const [meta] = await db.execute<(RowDataPacket & { next_id: number })[]>(
      "SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE",
    );
    const id = meta[0].next_id,
      epoch = Math.floor(Date.now() / 1000);
    await db.execute(
      "INSERT INTO customization_records(collection,id,payload) VALUES('custom_template',?,?)",
      [
        id,
        JSON.stringify({
          id,
          name: input.name,
          category_id: input.categoryId,
          width: input.width,
          high: input.height,
          style: input.style,
          type: "image",
          status: "0",
          publish: false,
          createtime: epoch,
          updatetime: epoch,
          templates: input.document.templates,
          clipart_categories: [],
        }),
      ],
    );
    await db.execute("UPDATE customization_meta SET next_id=? WHERE id=1", [id + 1]);
    await db.commit();
    return id;
  } catch (e) {
    await db.rollback();
    throw e;
  } finally {
    await db.end();
  }
}
