import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { drizzle } from "drizzle-orm/mysql2";
import mysql, { type RowDataPacket } from "mysql2/promise";
import { databaseUrl } from "@/infrastructure/config";
import * as schema from "@/lib/schema";
import { email as emailSchema, password as passwordSchema } from "@/modules/auth/schemas";
import { seedBanners } from "./banners";
import { seedLayoutBricks, seedLayoutHeader, seedLayoutHeroCategories } from "./layouts";
import {
  seedProductCategories,
  seedProductLabels,
  seedProducts,
  seedProductSkus,
  seedProductLabelRelations,
} from "./products";
import { seedOwner } from "./users";
import { seedLegalDocuments } from "@/modules/legal/repository";
import { seedVideos } from "./videos";
import { seedDemoData } from "./demo";

const marker = "mishop_local_initialization";
// These fingerprints differ only in consolidated schema or retired plugin identity.
// Accept known initialized local databases without applying future migrations.
const consolidatedBaseline = "21e0ee4fcb6bca74141189b71bfa0485fbfa5f27cbd03060dde9de7a2ba1498c";
const previousBaseline = "3fd5ae238c6de9f2e558049f12c280ea7717f967f7840a36ea90e1cc2568893c";
const legacyBaseline = "d2086e666cfe74dfcfbbbf95e3b15ff8b3e8f651ceb8e66b882eee720f4c7e03";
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

async function connectLocalDatabase(url: URL) {
  try {
    return await mysql.createConnection({ uri: url.toString(), multipleStatements: true });
  } catch (error) {
    if (!(error instanceof Error) || !("code" in error) || error.code !== "ER_BAD_DB_ERROR")
      throw new InitializationError(
        "Cannot connect to local MySQL. Start MySQL and check DATABASE_URL and credentials.",
      );
  }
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

export async function initializeLocalDatabase() {
  let url: URL;
  try {
    url = new URL(databaseUrl());
  } catch {
    throw new InitializationError("Set a valid local MySQL DATABASE_URL before initialization.");
  }
  if (
    process.env.NODE_ENV === "production" ||
    url.protocol !== "mysql:" ||
    !["localhost", "127.0.0.1", "[::1]"].includes(url.hostname) ||
    ["mysql", "information_schema", "performance_schema", "sys"].includes(
      decodeURIComponent(url.pathname.slice(1)).toLowerCase(),
    ) ||
    !/^[/][A-Za-z0-9_]+$/.test(url.pathname)
  ) {
    throw new InitializationError("Initialization is restricted to a local development database.");
  }
  const dir = join(process.cwd(), "migrations");
  const files = (await readdir(dir)).filter((file) => /^\d{3}-.+\.sql$/.test(file)).sort();
  if (files[0] !== "000-base-schema.sql") {
    throw new InitializationError("The migration baseline is missing.");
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
  const demo = demoSetting !== "false";
  const connection = await connectLocalDatabase(url);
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
        if (
          state?.completed === 1 &&
          (state.version === version ||
            (version === consolidatedBaseline &&
              [legacyBaseline, previousBaseline].includes(state.version)))
        ) {
          return { status: "already_initialized" as const, migrationCount: files.length };
        }
      }
      throw new InitializationError(
        "Database is not empty, or an initialization/migration is incomplete. No changes made. Use a new empty development database or review migrations after backing up.",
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
          `Migration ${files[index]} failed; database left untouched by any automatic cleanup. Use a new empty development database after checking the migration.`,
        );
      }
    }
    // All fresh content (including optional explicitly synthetic demo data) and
    // the final marker commit together. Never run this on an existing database.
    const db = drizzle({ client: connection, schema, mode: "default" });
    let stage = "catalog and content";
    try {
      await db.transaction(async (tx) => {
        await seedProductCategories(tx);
        await seedProductLabels(tx);
        await seedProducts(tx);
        await seedProductSkus(tx);
        await seedProductLabelRelations(tx);
        await seedBanners(tx);
        await seedVideos(tx);
        await seedLayoutHeader(tx);
        await seedLayoutHeroCategories(tx);
        await seedLayoutBricks(tx);
        await seedLegalDocuments(tx);
        stage = "owner and administrator roles";
        await seedOwner(tx, email, passwordHash);
        stage = "local synthetic demo data";
        if (demo) await seedDemoData(tx);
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
        `Initialization failed while seeding ${stage}${code}. Seed data rolled back; schema marker remains incomplete. Use a new empty development database after diagnosing the failure.`,
      );
    }
    return { status: "initialized" as const, migrationCount: files.length, demoData: demo };
  } finally {
    if (acquired) await connection.execute("SELECT RELEASE_LOCK(?)", [lock]).catch(() => undefined);
    await connection.end();
  }
}
