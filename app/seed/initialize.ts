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

const marker = "mishop_local_initialization";
export class InitializationError extends Error {}

export async function initializeLocalDatabase() {
  const url = new URL(databaseUrl());
  if (
    process.env.NODE_ENV === "production" ||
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
  const connection = await mysql.createConnection({
    uri: url.toString(),
    multipleStatements: true,
  });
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
        if (states[0]?.completed === 1 && states[0].version === version) {
          return { status: "already_initialized" as const, migrationCount: files.length };
        }
      }
      throw new InitializationError(
        "Database is not empty, or an initialization/migration is incomplete. No changes made. Use a new empty development database or review migrations after backing up.",
      );
    }
    const email = emailSchema.safeParse(process.env.MISHOP_SEED_ADMIN_EMAIL);
    const password = passwordSchema.safeParse(process.env.MISHOP_SEED_ADMIN_PASSWORD);
    if (!email.success || !password.success || password.data.length < 12) {
      throw new InitializationError(
        "Set MISHOP_SEED_ADMIN_EMAIL and a 12–20 character letters-and-digits MISHOP_SEED_ADMIN_PASSWORD.",
      );
    }
    const passwordHash = await bcrypt.hash(password.data, 12);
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
    // Data and the final marker commit together after schema migration. Never
    // seed fake users, addresses, reviews, custom orders, or real merchant data.
    const db = drizzle({ client: connection, schema, mode: "default" });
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
      await seedOwner(tx, email.data, passwordHash);
      await tx.execute(`UPDATE ${marker} SET completed=TRUE WHERE id=1`);
    });
    return { status: "initialized" as const, migrationCount: files.length };
  } finally {
    if (acquired) await connection.execute("SELECT RELEASE_LOCK(?)", [lock]).catch(() => undefined);
    await connection.end();
  }
}
