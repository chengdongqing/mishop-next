import { getTableColumns, getTableName } from "drizzle-orm";
import type { MySqlTable } from "drizzle-orm/mysql-core";
import type { Connection } from "mysql2/promise";
// 只复制读取所需的列定义。允许省略无关字段，避免依赖测试库已迁移。
export async function temporaryTables(connection: Connection, ...tables: MySqlTable[]) {
  for (const table of tables) {
    const columns = Object.values(getTableColumns(table)).map(
      (column) =>
        connection.escapeId(column.name) +
        " " +
        (column.getSQLType() === "serial" ? "int auto_increment primary key" : column.getSQLType()),
    );
    await connection.query(
      "CREATE TEMPORARY TABLE " +
        connection.escapeId(getTableName(table)) +
        " (" +
        columns.join(",") +
        ")",
    );
  }
}
