import { getRedis } from "@/infrastructure/redis";
import { SEARCH_KEYS } from "./redis-search-keys";
/** Explicit full recovery for maintenance/imports which bypass audited
 * catalog mutations. Regular admin writes are replayed from the committed
 * SQL audit journal and never increment the generation format revision. */
export async function invalidateCatalogSearch() {
  await getRedis().incr(SEARCH_KEYS.revision);
}
