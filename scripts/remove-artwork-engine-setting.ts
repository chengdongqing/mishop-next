/** One-time, loopback-only migration for existing local development databases.
 * Dry run by default; --apply requires a new backup file in an existing directory.
 * Fresh installations use the revised 000-base-schema.sql instead. */
import { open, readFile } from "node:fs/promises";
import { isAbsolute } from "node:path";
import { parse } from "dotenv";
import mysql, { type RowDataPacket } from "mysql2/promise";

const table = "storefront_appearance_settings";
const column = "artwork_engine";

async function main() {
  const args = process.argv.slice(2);
  const apply = args[0] === "--apply";
  const backup = apply && args[1] === "--backup" ? args[2] : undefined;
  if (args.length && (!apply || args.length !== 3 || !backup || !isAbsolute(backup)))
    throw Error("Use dry run or --apply --backup /absolute/new-private-file.json");
  const { DATABASE_URL } = parse(await readFile(".env.local", "utf8"));
  if (!DATABASE_URL) throw Error("Local database URL is missing");
  const url = new URL(DATABASE_URL);
  if (url.protocol !== "mysql:" || !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    throw Error("Only the local loopback development database is permitted");
  const db = await mysql.createConnection(url.href);
  let locked = false;
  try {
    const [locks] = await db.query<(RowDataPacket & { acquired: number })[]>(
      "SELECT GET_LOCK('mishop:remove-artwork-engine',5) AS acquired",
    );
    locked = locks[0]?.acquired === 1;
    if (!locked) throw Error("Another migration is running");
    const readColumn = async () => {
      const [rows] = await db.query<RowDataPacket[]>(
        "SELECT COLUMN_TYPE, COLUMN_DEFAULT, IS_NULLABLE FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=? AND COLUMN_NAME=?",
        [table, column],
      );
      return rows[0];
    };
    const [tables] = await db.query<RowDataPacket[]>(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME=?",
      [table],
    );
    if (tables.length !== 1) throw Error("Expected appearance settings table was not found");
    const metadata = await readColumn();
    if (!metadata) {
      console.log("The obsolete artwork engine column is already absent.");
      return;
    }
    if (
      metadata.COLUMN_TYPE !== "enum('svg','canvas')" ||
      metadata.COLUMN_DEFAULT !== "svg" ||
      metadata.IS_NULLABLE !== "NO"
    )
      throw Error("Unexpected column definition: no changes made");
    const [rows] = await db.query<RowDataPacket[]>(
      "SELECT id, artwork_engine FROM storefront_appearance_settings ORDER BY id",
    );
    console.log("Rows affected:", rows.length);
    if (!apply || !backup) {
      console.log("Dry run; the column is unchanged.");
      return;
    }
    // Only the obsolete field and its row IDs are written, never credentials or
    // unrelated settings. Exclusive creation prevents overwriting a prior backup.
    const file = await open(backup, "wx", 0o600);
    try {
      await file.writeFile(
        JSON.stringify(
          { table, column, metadata, rows, capturedAt: new Date().toISOString() },
          null,
          2,
        ) + "\n",
      );
      await file.sync();
    } finally {
      await file.close();
    }
    await db.query(
      "ALTER TABLE storefront_appearance_settings DROP COLUMN artwork_engine, ALGORITHM=INSTANT",
    );
    if (await readColumn()) throw Error("Column still exists after migration");
    console.log("Obsolete artwork engine column removed. Backup retained.");
  } finally {
    if (locked)
      await db.query("SELECT RELEASE_LOCK('mishop:remove-artwork-engine')").catch(() => {});
    await db.end();
  }
}
main().catch(() => {
  console.error(
    "Local artwork engine migration failed; check the backup and schema before retrying.",
  );
  process.exitCode = 1;
});
