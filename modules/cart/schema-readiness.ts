import type { Database } from "@/infrastructure/database";
import { sql } from "drizzle-orm";
import { CartError } from "./rules";

type LineTable = "cart_items" | "order_items";
const checks = new WeakMap<Database, Map<LineTable, Promise<void>>>();
export function lineSchemaMatches(fields: string[]) {
  return fields.includes("line_key") && fields.includes("customization");
}
/** Confirm the required native schema against actual database columns. Never
 * fall back to ordinary-only rows when a migration is missing or incomplete.
 */
export async function assertLineSchema(database: Database, table: LineTable) {
  let cache = checks.get(database);
  if (!cache) checks.set(database, (cache = new Map()));
  let check = cache.get(table);
  if (!check) {
    check = (async () => {
      const [rows] = await database.execute(
        sql.raw(
          table === "cart_items"
            ? "SHOW COLUMNS FROM cart_items WHERE Field IN ('line_key','customization')"
            : "SHOW COLUMNS FROM order_items WHERE Field IN ('line_key','customization')",
        ),
      );
      const fields = (rows as unknown as { Field: string }[]).map((row) => row.Field);
      if (!lineSchemaMatches(fields))
        throw new CartError("购物车或订单缺少定制字段，请先完成数据库迁移");
    })();
    cache.set(table, check);
    check.catch(() => cache?.delete(table));
  }
  await check;
}
