/** Guarded local one-time UUID → AUTO_INCREMENT migration. DRY RUN DEFAULT.
 * Run exclusively during a planned maintenance window; MySQL DDL commits
 * implicitly, and application writes must stay paused until verification. */
import mysql from "mysql2/promise";
import { loadEnvironment } from "./runtime";
import {
  readPlan,
  migrateIds,
  verifyMigrated,
  rollbackIds,
  finalizeIds,
} from "./migrate-dynamic-page-ids-core";
function fail(message: string): never {
  throw Error(message);
}
async function run() {
  loadEnvironment();
  const url = URL.parse(process.env.DATABASE_URL ?? "");
  if (
    !url ||
    url.protocol !== "mysql:" ||
    !["127.0.0.1", "localhost", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/mishop" ||
    url.search ||
    url.hash ||
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL
  )
    fail("Only the local development mishop database is permitted.");
  const args = process.argv.slice(2);
  const action = args.find((arg) =>
    ["--apply", "--verify", "--rollback", "--finalize"].includes(arg),
  );
  const flags = new Set(args);
  if (
    args.filter((arg) => ["--apply", "--verify", "--rollback", "--finalize"].includes(arg)).length >
    1
  )
    fail("Choose one migration action.");
  const expected =
    args.indexOf("--expect-plan") >= 0 ? args[args.indexOf("--expect-plan") + 1] : undefined;
  if (
    args.some(
      (arg) =>
        ![
          "--apply",
          "--verify",
          "--rollback",
          "--finalize",
          "--confirm-maintenance",
          "--expect-plan",
        ].includes(arg) && arg !== expected,
    )
  )
    fail("Unknown argument.");
  const write = action !== "--verify" && action !== undefined;
  if (write && !flags.has("--confirm-maintenance"))
    fail(
      "Write mode requires --confirm-maintenance: external backup made and all application writes paused.",
    );
  if (action === "--apply" && !/^[a-f0-9]{64}$/.test(expected ?? ""))
    fail("Apply requires the reviewed dry-run --expect-plan DIGEST.");
  if (action !== "--apply" && expected) fail("--expect-plan requires --apply.");
  const db = await mysql.createConnection({
    uri: url.toString(),
    multipleStatements: false,
    connectTimeout: 5000,
  });
  let locked = false;
  try {
    if (write) {
      const [rows] = await db.query<import("mysql2/promise").RowDataPacket[]>(
        "SELECT GET_LOCK('mishop:dynamic-page-id-migration',5) AS locked",
      );
      locked = rows[0]?.locked === 1;
      if (!locked) fail("Another migration is running.");
    }
    if (action === "--verify") {
      await db.query("START TRANSACTION READ ONLY");
      console.log(JSON.stringify(await verifyMigrated(db), null, 2));
      await db.rollback();
      return;
    }
    if (action === "--rollback") {
      await rollbackIds(db);
      console.log("Legacy UUID schema and exact product references restored.");
      return;
    }
    if (action === "--finalize") {
      await finalizeIds(db);
      console.log(
        "Migration backup tables removed; external backup is the remaining recovery source.",
      );
      return;
    }
    await db.query("START TRANSACTION READ ONLY");
    const plan = await readPlan(db);
    await db.rollback();
    if (action === "--apply") {
      if (plan.digest !== expected) fail("Plan changed since dry-run; no writes made.");
      await migrateIds(db, plan);
    }
    console.log(
      JSON.stringify(
        {
          mode: action === "--apply" ? "applied" : "dry-run",
          pages: plan.pages.length,
          bindings: plan.bindings.length,
          productReferences: plan.refs.length,
          mapping: plan.mapping,
          planDigest: plan.digest,
        },
        null,
        2,
      ),
    );
    if (action === "--apply")
      console.log(
        "UUID backup tables retained. Verify app/DB, then explicitly finalize or rollback while no application writes have occurred.",
      );
  } finally {
    if (locked)
      await db.query("SELECT RELEASE_LOCK('mishop:dynamic-page-id-migration')").catch(() => {});
    await db.end();
  }
}
run().catch((error) => {
  console.error(
    error instanceof Error && !("sql" in error) && !("code" in error)
      ? error.message
      : "Migration failed; inspect the database state. No automatic destructive cleanup.",
  );
  process.exitCode = 1;
});
