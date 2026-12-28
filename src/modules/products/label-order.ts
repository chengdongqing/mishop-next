import { cache } from "react";
import { sql } from "drizzle-orm";
import { getDatabase } from "@/infrastructure/database";
import { productLabels } from "@/lib/schema";

/** Older development databases remain readable until the additive migration is applied. */
export const hasLabelOrder = cache(async () => {
  const [rows] = await getDatabase().execute(
    sql`select count(*) as total from information_schema.columns where table_schema = database() and table_name = 'product_labels' and column_name = 'sort_no'`,
  );
  return Number((rows as unknown as { total: number }[])[0]?.total) === 1;
});
export function labelOrder(ready: boolean) {
  return ready ? sql<number>`${productLabels}.sort_no` : sql<number>`${productLabels.id}`;
}
