import { ADMIN_SEARCH, PUBLIC_SEARCH, type SearchNamespace } from "./redis-search-keys";
import "server-only";
import { randomUUID } from "node:crypto";
import { getDatabase } from "@/infrastructure/database";
import { getRedis } from "@/infrastructure/redis";
import {
  products,
  productCategories,
  productSkus,
  productLabels,
  productLabelRelations,
} from "@/lib/schema";
import { and, asc, eq, gt, inArray, sql } from "drizzle-orm";
import type Redis from "ioredis";
import type { SearchDocument } from "./search-engine";
import {
  generationKeys,
  INDEX_FORMAT,
  acquireBuild,
  releaseBuild,
  renewBuild,
  publishGeneration,
  createGeneration,
  writeGenerationBatch,
  verifyGeneration,
  parseGeneration,
  cleanupRetired,
  type SearchGeneration,
  RETIRED_GRACE_MS,
} from "./redis-search-index";
import { searchRedisGeneration } from "./redis-search-query";

const BATCH = 100;
// Immediate shared revision for all supported catalog changes. Direct SQL or
// a missed Redis invalidation after outage is reconciled within this lazy TTL.
const REFRESH_MS = 60_000;
const WAIT_MS = 15_000;
type Database = ReturnType<typeof getDatabase>;
type MutableDocument = SearchDocument & {
  skuNames: string[];
  skuIds: number[];
  attributes: string[];
  categories: string[];
  labels: string[];
};
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
/** Do not place an index into a Redis instance that could evict unrelated
 * application keys (sessions, verification, queues). No CONFIG SET. */
async function verifyCapacityPolicy(redis: Redis) {
  const raw = await redis.call("CONFIG", "GET", "maxmemory", "maxmemory-policy");
  if (!Array.isArray(raw)) throw Error("Cannot verify search Redis memory policy");
  const settings = new Map<string, string>();
  for (let i = 0; i + 1 < raw.length; i += 2) settings.set(String(raw[i]), String(raw[i + 1]));
  if (!settings.has("maxmemory") || !settings.has("maxmemory-policy"))
    throw Error("Cannot verify search Redis memory policy");
  if (Number(settings.get("maxmemory")) > 0 && settings.get("maxmemory-policy") !== "noeviction")
    throw Error("Search Redis requires non-evicting memory policy");
}
/** Build one consistent enabled-catalog read snapshot in bounded SQL keyset
 * batches. Redis stores each projection immediately; no complete catalog map
 * or index is retained in any Next.js process. */
async function build(
  db: Database,
  redis: Redis,
  gen: string,
  token: string,
  namespace: SearchNamespace,
) {
  return db.transaction(async (tx) => {
    const categories = await tx
      .select({
        id: productCategories.id,
        name: productCategories.name,
        parentId: productCategories.parentId,
      })
      .from(productCategories);
    const byCategory = new Map(categories.map((c) => [c.id, c]));
    let cursor = 0,
      count = 0;
    for (;;) {
      if (!(await renewBuild(redis, token, gen, namespace))) throw Error("Search build lease lost");
      const sources = await tx
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          description: sql<string | null>`left(${products.description},4096)`,
          categoryId: products.categoryId,
        })
        .from(products)
        .where(
          and(
            namespace === PUBLIC_SEARCH ? eq(products.enabled, true) : undefined,
            gt(products.id, cursor),
          ),
        )
        .orderBy(asc(products.id))
        .limit(BATCH);
      if (!sources.length) break;
      cursor = sources.at(-1)!.id;
      const docs = new Map<number, MutableDocument>();
      for (const source of sources) {
        const cat = byCategory.get(source.categoryId),
          parent = cat ? byCategory.get(cat.parentId) : undefined;
        docs.set(source.id, {
          ...source,
          skuNames: [],
          skuIds: [],
          attributes: [],
          categories: [cat?.name, parent?.name].filter((v): v is string => !!v),
          labels: [],
        });
      }
      const ids = sources.map((row) => row.id);
      const skus = await tx
        .select({
          id: productSkus.id,
          productId: productSkus.productId,
          name: productSkus.name,
          attributes: productSkus.attributes,
        })
        .from(productSkus)
        .where(inArray(productSkus.productId, ids));
      for (const sku of skus) {
        const doc = docs.get(sku.productId);
        if (!doc) continue;
        doc.skuIds.push(sku.id);
        doc.skuNames.push(sku.name);
        if (Array.isArray(sku.attributes))
          for (const attribute of sku.attributes) {
            if (typeof attribute?.name === "string" && typeof attribute?.value === "string")
              doc.attributes.push(attribute.name, attribute.value);
          }
      }
      const labels = await tx
        .select({ productId: productLabelRelations.productId, name: productLabels.name })
        .from(productLabelRelations)
        .innerJoin(productLabels, eq(productLabels.id, productLabelRelations.labelId))
        .where(inArray(productLabelRelations.productId, ids));
      for (const label of labels) docs.get(label.productId)?.labels.push(label.name);
      await writeGenerationBatch(redis, gen, [...docs.values()], namespace);
      count += docs.size;
      if (sources.length < BATCH) break;
    }
    return count;
  });
}
const fresh = (active: SearchGeneration | null, revision: string) =>
  active &&
  active.format === INDEX_FORMAT &&
  active.revision === revision &&
  Date.now() - active.builtAt < REFRESH_MS;
async function ensureGeneration(
  redis: Redis,
  namespace: SearchNamespace,
): Promise<SearchGeneration> {
  const started = Date.now();
  for (;;) {
    const [raw, revision] = await redis.mget(namespace.active, namespace.revision);
    const current = parseGeneration(raw),
      version = revision ?? "0";
    if (fresh(current, version)) {
      const active = current!;
      const keys = generationKeys(active.gen, namespace);
      if (active.count > 0 && (await redis.exists(keys.masks, keys.lex)) !== 2) {
        await invalidateGeneration(redis, active.gen, namespace);
        continue;
      }
      // One shared bounded integrity/GC tick, scoped entirely to this catalog.
      if ((await redis.set(namespace.prefix + "gc-tick", "1", "PX", 15000, "NX")) === "OK") {
        try {
          await verifyGeneration(redis, active.gen, active.count, namespace);
        } catch {
          await invalidateGeneration(redis, active.gen, namespace);
          continue;
        }
        await cleanupRetired(redis, namespace);
      }
      return active;
    }
    if (Date.now() - started > WAIT_MS) throw Error("Search index refresh in progress");
    const token = randomUUID();
    if (!(await acquireBuild(redis, token, namespace))) {
      await sleep(150);
      continue;
    }
    try {
      const [latestRaw, latestRevision] = await redis.mget(namespace.active, namespace.revision);
      const latest = parseGeneration(latestRaw),
        revisionAtStart = latestRevision ?? "0";
      if (fresh(latest, revisionAtStart)) return latest!;
      await verifyCapacityPolicy(redis);
      await cleanupRetired(redis, namespace);
      const gen = randomUUID().replace(/-/g, "");
      try {
        await createGeneration(redis, gen, namespace);
        const count = await build(getDatabase(), redis, gen, token, namespace);
        if (!(await renewBuild(redis, token, gen, namespace)))
          throw Error("Search build lease lost");
        await verifyGeneration(redis, gen, count, namespace);
        const result = {
          gen,
          count,
          format: INDEX_FORMAT,
          builtAt: Date.now(),
          revision: revisionAtStart,
        };
        if (await publishGeneration(redis, token, result, namespace)) return result;
      } catch (error) {
        // Never remove active generation on an uncertain publish reply. GC
        // rechecks the active pointer before reclaiming this candidate.
        await redis.zadd(namespace.gc, Date.now() + RETIRED_GRACE_MS, gen).catch(() => {});
        throw error;
      }
      await redis.zadd(namespace.gc, Date.now() + RETIRED_GRACE_MS, gen);
    } finally {
      await releaseBuild(redis, token, namespace).catch(() => {});
    }
  }
}
const INVALIDATE_MISSING = `
 local raw=redis.call("GET",KEYS[1])
 if not raw then return 0 end
 local ok,v=pcall(cjson.decode,raw)
 if ok and v.gen==ARGV[1] then redis.call("DEL",KEYS[1]);redis.call("ZADD",KEYS[2],ARGV[2],ARGV[1]);return 1 end
 return 0
`;
async function invalidateGeneration(redis: Redis, gen: string, namespace: SearchNamespace) {
  await redis.eval(
    INVALIDATE_MISSING,
    2,
    namespace.active,
    namespace.gc,
    gen,
    Date.now() + RETIRED_GRACE_MS,
  );
}
export async function rankCatalogSearch(keyword: string, scope: "public" | "admin" = "public") {
  const namespace = scope === "admin" ? ADMIN_SEARCH : PUBLIC_SEARCH;
  const redis = getRedis(),
    active = await ensureGeneration(redis, namespace);
  try {
    return await searchRedisGeneration(redis, active.gen, keyword, namespace);
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !/unknown index|no such index|SEARCH_INDEX_NOT_FOUND|index not found/i.test(error.message)
    )
      throw error;
    // Index metadata can outlive an interrupted restore. CAS only our stale
    // active pointer, then one rebuild/retry; never clear unrelated Redis keys.
    await invalidateGeneration(redis, active.gen, namespace);
    const rebuilt = await ensureGeneration(redis, namespace);
    return searchRedisGeneration(redis, rebuilt.gen, keyword, namespace);
  }
}
