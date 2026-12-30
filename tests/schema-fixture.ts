import { readFileSync } from "node:fs";

const schema = new URL("../migrations/000-base-schema.sql", import.meta.url);

export function baselineStatements(...tables: string[]): string[] {
  const statements = readFileSync(schema, "utf8").split(/;\r?\n/);
  return tables.flatMap((table) => {
    const ddl = statements.find((sql) => sql.trimStart().startsWith(`CREATE TABLE \`${table}\` (`));
    if (!ddl) throw new Error(`Baseline is missing fixture table ${table}`);
    return table === "customization_meta"
      ? [ddl.trim(), "INSERT INTO customization_meta(id,next_id) VALUES(1,1)"]
      : [ddl.trim()];
  });
}

/** Derive fixture-only additive column definitions from the canonical schema. */
export function baselineColumnDefinition(table: string, column: string): string {
  const prefix = "`" + column + "` ";
  const definition = baselineStatements(table)[0]
    .split(/\r?\n/)
    .map((line) => line.trim())
    .find((line) => line.startsWith(prefix));
  if (!definition) throw new Error("Baseline is missing fixture column " + table + "." + column);
  return definition.replace(/,$/, "");
}
