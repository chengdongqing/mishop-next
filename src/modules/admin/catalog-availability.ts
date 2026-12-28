import { sql, type SQLWrapper } from "drizzle-orm";
/** Canonical inventory partitions for overview cards and filtered catalog.
 * A missing left-join row is the same as zero variants/stock. Published is
 * an inclusive status; the four detailed filters are mutually exclusive. */
export function catalogAvailability(enabled: SQLWrapper, variants: SQLWrapper, stock: SQLWrapper) {
  return {
    published: sql`${enabled}=true`,
    unpublished: sql`${enabled}=false`,
    missing: sql`${enabled}=true and coalesce(${variants},0)=0`,
    "out-of-stock": sql`${enabled}=true and coalesce(${variants},0)>0 and coalesce(${stock},0)<=0`,
    available: sql`${enabled}=true and coalesce(${variants},0)>0 and coalesce(${stock},0)>0`,
  };
}
