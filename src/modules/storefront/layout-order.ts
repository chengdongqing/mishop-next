import { cache } from "react";
import { sql, type SQLWrapper } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";

export const hasHomeLayoutOrder = cache(async () => {
  const [rows] = await getDatabase().execute(sql`
    select count(*) as total from information_schema.columns
    where table_schema = database() and column_name = 'sort_no'
      and table_name in ('layout_header_navs', 'layout_hero_categories', 'layout_bricks', 'layout_brick_tabs')
  `);
  return Number((rows as unknown as { total: number }[])[0]?.total) === 4;
});

export function homeLayoutOrder(table: SQLWrapper & { id: SQLWrapper }, ready: boolean) {
  return ready ? sql<number>`${table}.sort_no` : sql<number>`${table.id}`;
}
