import type { Connection, RowDataPacket } from "mysql2/promise";

type SchemaTable = {
  columns: string[];
  indexes: Map<string, { columns: string[]; unique: boolean }>;
  constraints: string[];
};

/** The checked-in baseline is the only schema source of truth. Read its
 * declared tables, columns, keys and constraints, without executing SQL. */
export function baselineRequirements(sql: string) {
  const result = new Map<string, SchemaTable>();
  for (const match of sql.matchAll(
    /^CREATE TABLE `([a-z0-9_]+)` \(\r?\n([\s\S]+?)\r?\n\) ENGINE=/gm,
  )) {
    const table: SchemaTable = { columns: [], indexes: new Map(), constraints: [] };
    for (const rawLine of match[2].split(/\r?\n/)) {
      const line = rawLine.trim();
      if (/^REFERENCES\b/i.test(line)) continue;
      const constraint = /^CONSTRAINT `?([a-z0-9_]+)`? /i.exec(line);
      if (constraint) {
        table.constraints.push(constraint[1]);
        continue;
      }
      const index = /^(PRIMARY KEY|UNIQUE KEY|KEY)\s+(?:`?([a-z0-9_]+)`?\s+)?\(([^)]+)\)/i.exec(
        line,
      );
      if (index) {
        table.indexes.set(index[2] ?? "PRIMARY", {
          columns: index[3].split(",").map((value) => value.trim().replaceAll("`", "")),
          unique: index[1].toUpperCase() !== "KEY",
        });
        continue;
      }
      const column = /^(?:`([a-z0-9_]+)`|([a-z0-9_]+))\s+[a-z]+\b/i.exec(line);
      if (!column) throw new Error("Unsupported baseline declaration in " + match[1]);
      const name = column[1] ?? column[2];
      table.columns.push(name);
      if (/\bPRIMARY KEY\b/i.test(line))
        table.indexes.set("PRIMARY", { columns: [name], unique: true });
    }
    if (!table.columns.length || result.has(match[1]))
      throw new Error("Incomplete baseline declaration in " + match[1]);
    result.set(match[1], table);
  }
  if (!result.size || result.size !== [...sql.matchAll(/^CREATE TABLE\b/gm)].length)
    throw new Error("Incomplete baseline requirements");
  return result;
}

/** Read-only readiness validation. Extra tables/columns are allowed; missing
 * required objects and changed unique index layouts are rejected. */
export async function missingBaselineObjects(connection: Connection, sql: string) {
  const expected = baselineRequirements(sql);
  const [columns] = await connection.query<
    (RowDataPacket & { tableName: string; columnName: string })[]
  >(`SELECT TABLE_NAME AS tableName, COLUMN_NAME AS columnName
    FROM information_schema.COLUMNS WHERE TABLE_SCHEMA=DATABASE()`);
  const [indexes] = await connection.query<
    (RowDataPacket & {
      tableName: string;
      indexName: string;
      columnName: string;
      nonUnique: number;
    })[]
  >(`SELECT TABLE_NAME AS tableName, INDEX_NAME AS indexName,
    COLUMN_NAME AS columnName, NON_UNIQUE AS nonUnique
    FROM information_schema.STATISTICS WHERE TABLE_SCHEMA=DATABASE()
    ORDER BY TABLE_NAME, INDEX_NAME, SEQ_IN_INDEX`);
  const [constraints] = await connection.query<
    (RowDataPacket & { tableName: string; constraintName: string })[]
  >(`SELECT TABLE_NAME AS tableName, CONSTRAINT_NAME AS constraintName
    FROM information_schema.TABLE_CONSTRAINTS WHERE TABLE_SCHEMA=DATABASE()`);
  const missing: string[] = [];
  for (const [name, table] of expected) {
    const actual = new Set(
      columns.filter((row) => row.tableName === name).map((row) => row.columnName),
    );
    if (!actual.size) {
      missing.push(name);
      continue;
    }
    for (const column of table.columns) if (!actual.has(column)) missing.push(name + "." + column);
    for (const [index, definition] of table.indexes) {
      const found = indexes.filter((row) => row.tableName === name && row.indexName === index);
      if (
        found.map((row) => row.columnName).join(",") !== definition.columns.join(",") ||
        found.some((row) => (Number(row.nonUnique) === 0) !== definition.unique) ||
        found.length === 0
      )
        missing.push(name + "." + index + " (index)");
    }
    const actualConstraints = new Set(
      constraints.filter((row) => row.tableName === name).map((row) => row.constraintName),
    );
    for (const constraint of table.constraints)
      if (!actualConstraints.has(constraint))
        missing.push(name + "." + constraint + " (constraint)");
  }
  return missing;
}
