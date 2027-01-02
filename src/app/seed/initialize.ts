import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/mysql2";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { databaseUrl } from "@/infrastructure/config";
import * as schema from "@/lib/schema";
import { email as emailSchema, password as passwordSchema } from "@/modules/auth/schemas";
import { seedStorefrontContent } from "./storefront";
import { missingBaselineObjects } from "./schema-readiness";
import { seedOwner } from "./users";
import { seedLegalDocuments } from "@/modules/legal/repository";
import { seedDemoData } from "./demo";
import { seedMaterials } from "./material-resources";
import { seedFonts } from "./font-resources";

const marker = "mishop_local_initialization";
export class InitializationError extends Error {}

function seedCredentials() {
  const email = emailSchema.safeParse(process.env.MISHOP_SEED_ADMIN_EMAIL);
  const password = passwordSchema.safeParse(process.env.MISHOP_SEED_ADMIN_PASSWORD);
  if (!email.success || !password.success || password.data.length < 12) {
    throw new InitializationError(
      "Set MISHOP_SEED_ADMIN_EMAIL and a 12–20 character letters-and-digits MISHOP_SEED_ADMIN_PASSWORD.",
    );
  }
  return { email: email.data, password: password.data };
}

async function connectDatabase(url: URL, production: boolean) {
  try {
    return await mysql.createConnection({ uri: url.toString(), multipleStatements: true });
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "ER_BAD_DB_ERROR")
      throw new InitializationError(
        "Cannot connect to MySQL. Start MySQL and check DATABASE_URL and credentials.",
      );
  }
  if (production)
    throw new InitializationError(
      "Create the empty production database explicitly before running initialization.",
    );
  // The absent database name was already restricted to safe local identifiers.
  // Validate operator credentials before creating anything.
  seedCredentials();
  const bootstrap = new URL(url);
  bootstrap.pathname = "/";
  let connection: Awaited<ReturnType<typeof mysql.createConnection>> | undefined;
  try {
    connection = await mysql.createConnection({ uri: bootstrap.toString() });
    await connection.query(
      "CREATE DATABASE IF NOT EXISTS " +
        connection.escapeId(url.pathname.slice(1)) +
        " CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci",
    );
  } catch {
    throw new InitializationError(
      "The configured local database does not exist and could not be created. Check MySQL CREATE DATABASE permission.",
    );
  } finally {
    await connection?.end();
  }
  return mysql.createConnection({ uri: url.toString(), multipleStatements: true });
}

export async function initializeLocalDatabase(options: { production?: boolean } = {}) {
  const production = options.production === true;
  let url: URL;
  try {
    url = new URL(databaseUrl());
  } catch {
    throw new InitializationError("Set a valid MySQL DATABASE_URL before initialization.");
  }
  if (
    (production ? process.env.NODE_ENV !== "production" : process.env.NODE_ENV === "production") ||
    url.protocol !== "mysql:" ||
    (!production && !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname)) ||
    ["mysql", "information_schema", "performance_schema", "sys"].includes(
      decodeURIComponent(url.pathname.slice(1)).toLowerCase(),
    ) ||
    !/^[/][A-Za-z0-9_]+$/.test(url.pathname)
  ) {
    throw new InitializationError(
      "Use a local development database, or the explicit production CLI with NODE_ENV=production and a safe database name.",
    );
  }
  const dir = join(process.cwd(), "migrations");
  const files = (await readdir(dir)).filter((file) => /^\d{3}-.+\.sql$/.test(file)).sort();
  if (files.length !== 1 || files[0] !== "000-base-schema.sql") {
    throw new InitializationError(
      "Expected exactly one fresh database baseline (000-base-schema.sql).",
    );
  }
  const migrations = await Promise.all(files.map((file) => readFile(join(dir, file), "utf8")));
  const version = createHash("sha256")
    .update(JSON.stringify([files, migrations]))
    .digest("hex");
  const lock = `mishop:init:${createHash("sha256").update(url.pathname).digest("hex").slice(0, 32)}`;
  // Multiple statements are enabled only for this private connection reading
  // checked-in migration scripts, never application or user-supplied SQL.
  const demoSetting = process.env.MISHOP_SEED_DEMO_DATA;
  if (
    demoSetting !== undefined &&
    demoSetting !== "" &&
    demoSetting !== "true" &&
    demoSetting !== "false"
  )
    throw new InitializationError("MISHOP_SEED_DEMO_DATA must be true or false.");
  const demo = demoSetting === "true";
  if (production && demo) throw new InitializationError("Demo data is forbidden in production.");
  const connection = await connectDatabase(url, production);
  let acquired = false;
  try {
    const [locks] = await connection.execute<(RowDataPacket & { acquired: number })[]>(
      "SELECT GET_LOCK(?, 5) AS acquired",
      [lock],
    );
    acquired = locks[0]?.acquired === 1;
    if (!acquired) throw new InitializationError("Another initializer is running.");
    const [tables] = await connection.query<RowDataPacket[]>(
      "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE()",
    );
    if (tables.length) {
      if (tables.some((row) => row.TABLE_NAME === marker)) {
        const [states] = await connection.query<
          (RowDataPacket & { version: string; completed: number })[]
        >(`SELECT version, completed FROM ${marker} WHERE id=1`);
        const state = states[0];
        if (state?.completed === 1 && state.version === version) {
          const missing = await missingBaselineObjects(connection, migrations[0]);
          if (missing.length)
            throw new InitializationError(
              "Database schema is incomplete (no changes made): " + missing.slice(0, 8).join(", "),
            );
          return { status: "already_initialized" as const, migrationCount: files.length };
        }
      }
      throw new InitializationError(
        "Database is not empty, or an initialization/migration is incomplete. No changes made. Use a new empty database or review migrations after backing up.",
      );
    }
    const { email, password } = seedCredentials();
    const passwordHash = await bcrypt.hash(password, 12);
    // DDL commits implicitly in MySQL. A deliberately persistent marker prevents
    // accidental replay if execution is interrupted midway through initialization.
    await connection.query(
      `CREATE TABLE ${marker} (id TINYINT PRIMARY KEY, version CHAR(64) NOT NULL, completed BOOLEAN NOT NULL DEFAULT FALSE) ENGINE=InnoDB`,
    );
    await connection.execute(`INSERT INTO ${marker}(id,version) VALUES(1,?)`, [version]);
    for (const [index, sql] of migrations.entries()) {
      try {
        await connection.query(sql);
      } catch {
        throw new InitializationError(
          `Migration ${files[index]} failed; database left untouched by any automatic cleanup. Use a new empty database after checking the migration.`,
        );
      }
    }
    const missing = await missingBaselineObjects(connection, migrations[0]);
    if (missing.length)
      throw new InitializationError(
        "Baseline schema is incomplete: " + missing.slice(0, 8).join(", "),
      );
    // All fresh content (including optional explicitly synthetic demo data) and
    // the final marker commit together. Never run this on an existing database.
    const db = drizzle({ client: connection, schema, mode: "default" });
    let stage = "catalog and content";
    try {
      await db.transaction(async (tx) => {
        await seedStorefrontContent(tx, demo);
        await seedLegalDocuments(tx);
        stage = "owner and administrator roles";
        await seedOwner(tx, email, passwordHash);
        stage = "local synthetic demo data";
        if (demo) await seedDemoData(tx);
        stage = "built-in material resources";
        await seedMaterials(tx);
        stage = "built-in font resources";
        await seedFonts(tx);
        stage = "initialization completion";
        await tx.execute(`UPDATE ${marker} SET completed=TRUE WHERE id=1`);
      });
    } catch (error) {
      const cause = error instanceof Error ? (error.cause ?? error) : undefined;
      const code =
        cause &&
        typeof cause === "object" &&
        "code" in cause &&
        typeof cause.code === "string" &&
        /^ER_[A-Z0-9_]+$/.test(cause.code)
          ? " (" + cause.code + ")"
          : "";
      throw new InitializationError(
        `Initialization failed while seeding ${stage}${code}. Seed data rolled back; schema marker remains incomplete. Use a new empty database after diagnosing the failure.`,
      );
    }
    return { status: "initialized" as const, migrationCount: files.length, demoData: demo };
  } finally {
    if (acquired) await connection.execute("SELECT RELEASE_LOCK(?)", [lock]).catch(() => undefined);
    await connection.end();
  }
}
