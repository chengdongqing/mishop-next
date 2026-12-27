import { getRedis } from "@/infrastructure/redis";
import { SEARCH_KEYS } from "./redis-search-keys";
/** A committed catalog mutation must not be reported as failed solely because
 * search Redis is unavailable. A later lazy refresh catches that outage. */
export async function invalidateCatalogSearch() {
  try {
    await getRedis().incr(SEARCH_KEYS.revision);
  } catch {
    console.warn("Catalog search revision unavailable; scheduled refresh will recover.");
  }
}
