/** Explicit local operator tool. Defaults to a read-only transaction. Never
 * initialize tables, alter schema or fetch private/user records. */
import { readFileSync, statSync } from "node:fs";
import mysql from "mysql2/promise";
import { loadEnvironment } from "./runtime";
import { parseManifest, planBackfill, applyPlan } from "./backfill-storefront-translations-core";

function readInput(path: string) {
  const info = statSync(path);
  if (!info.isFile() || info.size > 2 * 1024 * 1024)
    throw Error("Manifest must be a regular file below 2 MiB.");
  return JSON.parse(readFileSync(path, "utf8")) as unknown;
}
function args(argv: string[]) {
  const result: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (Object.hasOwn(result, arg)) throw Error("Duplicate flag.");
    if (arg === "--apply" || arg === "--confirm-local-mishop") result[arg] = true;
    else if (
      ["--operator", "--products", "--expect-plan"].includes(arg) &&
      argv[i + 1] &&
      !argv[i + 1].startsWith("--")
    )
      result[arg] = argv[++i];
    else
      throw Error(
        "Usage: --operator FILE --products FILE [--apply --confirm-local-mishop --expect-plan DIGEST]",
      );
  }
  if (typeof result["--operator"] !== "string" || typeof result["--products"] !== "string")
    throw Error("Both manifests are required.");
  if (
    result["--apply"] &&
    (!result["--confirm-local-mishop"] ||
      typeof result["--expect-plan"] !== "string" ||
      !/^[a-f0-9]{64}$/.test(result["--expect-plan"]))
  )
    throw Error("Apply requires explicit local confirmation and the reviewed dry-run plan digest.");
  if (!result["--apply"] && (result["--confirm-local-mishop"] || result["--expect-plan"]))
    throw Error("Apply flags require --apply.");
  return result;
}
function localUrl(raw: string | undefined) {
  const url = URL.parse(raw ?? "");
  if (
    !url ||
    url.protocol !== "mysql:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    url.pathname !== "/mishop" ||
    url.search ||
    url.hash ||
    process.env.NODE_ENV === "production" ||
    process.env.VERCEL
  )
    throw Error("Refusing anything except the local development MySQL mishop database.");
  return url.toString();
}
async function run() {
  const parsed = args(process.argv.slice(2));
  loadEnvironment();
  const url = localUrl(process.env.DATABASE_URL);
  const manifest = parseManifest(
    readInput(String(parsed["--operator"])),
    readInput(String(parsed["--products"])),
  );
  const apply = parsed["--apply"] === true;
  const connection = await mysql.createConnection({
    uri: url,
    connectTimeout: 5000,
    multipleStatements: false,
  });
  try {
    await connection.query(apply ? "START TRANSACTION" : "START TRANSACTION READ ONLY");
    const plan = await planBackfill(connection, manifest, apply);
    if (apply) {
      if (plan.digest !== parsed["--expect-plan"])
        throw Error("Plan changed since dry-run; no writes committed. Review a new dry-run.");
      await applyPlan(connection, plan);
      await connection.commit();
    } else await connection.rollback();
    console.log(
      JSON.stringify(
        {
          mode: apply ? "applied" : "dry-run",
          examined: plan.examined,
          changed: plan.entries.length,
          byTable: plan.affected,
          productIds: plan.productIds,
          planDigest: plan.digest,
        },
        null,
        2,
      ),
    );
    if (apply && plan.entries.length)
      console.log(
        "Committed content only. Use the reviewed storefront and Redis catalog cache invalidation/recovery procedure separately.",
      );
  } catch (error) {
    await connection.rollback();
    if (error instanceof Error && !("sql" in error) && !("code" in error)) throw error;
    throw Error(
      "Database backfill failed; no writes committed. Check the reviewed schema and database availability.",
    );
  } finally {
    await connection.end();
  }
}
run().catch((error) => {
  console.error(
    error instanceof Error && !("sql" in error) && !("code" in error)
      ? error.message
      : "Backfill failed; check connection and schema.",
  );
  process.exitCode = 1;
});
