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
  catalogEditEvents,
  publicationEvents,
  contentEditEvents,
} from "@/lib/schema";
import { and, asc, eq, gt, inArray, isNull, sql } from "drizzle-orm";
import type Redis from "ioredis";
import {
  makeSearchDocument,
  addSearchSku,
  addSearchLabel,
  type CatalogSearchSource as Source,
  type CatalogSearchCategory as Category,
  type MutableSearchDocument as MutableDocument,
} from "./search-document";
import { equalLocalizedContentTranslations } from "@/i18n/localized-content";
import {
  generationKeys,
  INDEX_FORMAT,
  acquireBuild,
  releaseBuild,
  renewBuild,
  publishGeneration,
  createGeneration,
  writeGenerationBatch,
  replaceGenerationBatch,
  beginIncremental,
  verifyGeneration,
  parseGeneration,
  cleanupRetired,
  type SearchGeneration,
  RETIRED_GRACE_MS,
} from "./redis-search-index";
import { searchRedisGeneration } from "./redis-search-query";

const BATCH = 100;
// Catalog audit records committed with each mutation form the durable
// change journal, including when Redis is unavailable during a save.
const EVENT_BATCH = 200;
type Cursors = NonNullable<SearchGeneration["cursors"]>;
const emptyCursors: Cursors = { edits: 0, publication: 0, taxonomy: 0 };
const WAIT_MS = 15_000;
type Database = ReturnType<typeof getDatabase>;
type Tx = Parameters<Parameters<Database["transaction"]>[0]>[0];
const categoryFields = {
  id: productCategories.id,
  name: productCategories.name,
  translations: productCategories.translations,
  parentId: productCategories.parentId,
};
const productFields = {
  id: products.id,
  name: products.name,
  translations: products.translations,
  attributeTranslations: products.attributeTranslations,
  slug: products.slug,
  description: sql<string | null>`left(${products.description},4096)`,
  categoryId: products.categoryId,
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
async function projectDocuments(
  tx: Tx,
  sources: readonly Source[],
  categories: readonly Category[],
) {
  const byCategory = new Map(categories.map((c) => [c.id, c]));
  const docs = new Map<number, MutableDocument>();
  const bySource = new Map(sources.map((source) => [source.id, source]));
  for (const source of sources) {
    const cat = byCategory.get(source.categoryId),
      parent = cat ? byCategory.get(cat.parentId) : undefined;
    docs.set(source.id, makeSearchDocument(source, cat, parent));
  }
  const ids = sources.map((row) => row.id);
  const skus = await tx
    .select({
      id: productSkus.id,
      productId: productSkus.productId,
      name: productSkus.name,
      translations: productSkus.translations,
      attributes: productSkus.attributes,
    })
    .from(productSkus)
    .where(and(inArray(productSkus.productId, ids), isNull(productSkus.deletedAt)));
  for (const sku of skus) {
    const doc = docs.get(sku.productId),
      source = bySource.get(sku.productId);
    if (doc && source) addSearchSku(doc, source, sku);
  }
  const labels = await tx
    .select({
      productId: productLabelRelations.productId,
      name: productLabels.name,
      translations: productLabels.translations,
    })
    .from(productLabelRelations)
    .innerJoin(productLabels, eq(productLabels.id, productLabelRelations.labelId))
    .where(inArray(productLabelRelations.productId, ids));
  for (const label of labels) {
    const doc = docs.get(label.productId);
    if (doc) addSearchLabel(doc, label);
  }
  return docs;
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
    const categories = await tx.select(categoryFields).from(productCategories);
    let cursor = 0,
      count = 0;
    for (;;) {
      if (!(await renewBuild(redis, token, gen, namespace))) throw Error("Search build lease lost");
      const sources = await tx
        .select(productFields)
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
      const docs = await projectDocuments(tx, sources, categories);
      await writeGenerationBatch(redis, gen, [...docs.values()], namespace);
      count += docs.size;
      if (sources.length < BATCH) break;
    }
    return count;
  });
}
/** An ordered locking range read traverses any uncommitted earlier IDs before
 * moving the watermark. Do not use MAX(id) alone: AUTO_INCREMENT order need
 * not be transaction commit order. Lock audit ranges only, then release the
 * transaction before reading catalog rows or writing Redis to avoid lock cycles. */
async function readPage(tx: Tx, from: Cursors, size = EVENT_BATCH) {
  const edits = await tx
    .select({ id: catalogEditEvents.id, productId: catalogEditEvents.productId })
    .from(catalogEditEvents)
    .where(gt(catalogEditEvents.id, from.edits))
    .orderBy(asc(catalogEditEvents.id))
    .limit(size)
    .for("share");
  const publication = await tx
    .select({ id: publicationEvents.id, productId: publicationEvents.productId })
    .from(publicationEvents)
    .where(gt(publicationEvents.id, from.publication))
    .orderBy(asc(publicationEvents.id))
    .limit(size)
    .for("share");
  const taxonomy = await tx
    .select({
      id: contentEditEvents.id,
      resource: contentEditEvents.resource,
      resourceId: contentEditEvents.resourceId,
      beforeData: contentEditEvents.beforeData,
      afterData: contentEditEvents.afterData,
    })
    .from(contentEditEvents)
    .where(gt(contentEditEvents.id, from.taxonomy))
    .orderBy(asc(contentEditEvents.id))
    .limit(size)
    .for("share");
  const next = {
    edits: edits.at(-1)?.id ?? from.edits,
    publication: publication.at(-1)?.id ?? from.publication,
    taxonomy: taxonomy.at(-1)?.id ?? from.taxonomy,
  };
  return {
    next,
    edits,
    publication,
    taxonomy,
    more: [edits.length, publication.length, taxonomy.length].includes(size),
  };
}
function cursorEqual(a: Cursors, b: Cursors) {
  return a.edits === b.edits && a.publication === b.publication && a.taxonomy === b.taxonomy;
}
// A cold build consumes just the checkpoint before its data snapshot. All
// subsequently committed audit events remain eligible for incremental replay.
async function initialCheckpoint(db: Database) {
  return db.transaction(
    async (tx) => {
      let cursor = emptyCursors;
      for (;;) {
        const edits = await tx
          .select({ id: catalogEditEvents.id })
          .from(catalogEditEvents)
          .where(gt(catalogEditEvents.id, cursor.edits))
          .orderBy(asc(catalogEditEvents.id))
          .limit(1000)
          .for("share");
        const publication = await tx
          .select({ id: publicationEvents.id })
          .from(publicationEvents)
          .where(gt(publicationEvents.id, cursor.publication))
          .orderBy(asc(publicationEvents.id))
          .limit(1000)
          .for("share");
        const taxonomy = await tx
          .select({ id: contentEditEvents.id })
          .from(contentEditEvents)
          .where(gt(contentEditEvents.id, cursor.taxonomy))
          .orderBy(asc(contentEditEvents.id))
          .limit(1000)
          .for("share");
        cursor = {
          edits: edits.at(-1)?.id ?? cursor.edits,
          publication: publication.at(-1)?.id ?? cursor.publication,
          taxonomy: taxonomy.at(-1)?.id ?? cursor.taxonomy,
        };
        if (![edits.length, publication.length, taxonomy.length].includes(1000)) return cursor;
      }
    },
    { isolationLevel: "repeatable read" },
  );
}
/** Indexed MAX(id) checks detect both pending edits and a restored/reset
 * audit journal. A generation ahead of any journal cannot safely be replayed. */
async function auditCursorState(db: Database, cursor: Cursors) {
  const [raw] = await db.execute(sql`
    SELECT COALESCE((SELECT MAX(id) FROM catalog_edit_events), 0) AS edits,
      COALESCE((SELECT MAX(id) FROM catalog_publication_events), 0) AS publication,
      COALESCE((SELECT MAX(id) FROM content_edit_events), 0) AS taxonomy
  `);
  const latest = (raw as unknown as Cursors[])[0];
  if (!latest) throw Error("Search audit checkpoint unavailable");
  const keys = ["edits", "publication", "taxonomy"] as const;
  if (keys.some((key) => Number(latest[key]) < cursor[key])) return "rewound";
  if (keys.some((key) => Number(latest[key]) > cursor[key])) return "pending";
  return "current";
}
async function affectedIds(db: Database, page: Awaited<ReturnType<typeof readPage>>) {
  const ids = new Set([...page.edits, ...page.publication].map((event) => event.productId));
  const categories = new Set<number>(),
    labels = new Set<number>();
  for (const event of page.taxonomy) {
    const before = event.beforeData as Record<string, unknown> | null;
    const after = event.afterData as Record<string, unknown> | null;
    // Translation-only name edits invalidate the same affected products as
    // canonical renames. Creation, unreferenced deletion, reorder and image
    // edits remain irrelevant to text postings.
    if (!before || !after || after.action) continue;
    const namesChanged =
      before.name !== after.name ||
      !equalLocalizedContentTranslations(before.translations, after.translations, ["name"]);
    if (event.resource === "category" && (namesChanged || before.parentId !== after.parentId))
      categories.add(event.resourceId);
    if (event.resource === "label" && namesChanged) labels.add(event.resourceId);
  }
  if (categories.size) {
    const children = await db
      .select({ id: productCategories.id })
      .from(productCategories)
      .where(inArray(productCategories.parentId, [...categories]));
    for (const child of children) categories.add(child.id);
    const rows = await db
      .select({ id: products.id })
      .from(products)
      .where(inArray(products.categoryId, [...categories]));
    for (const row of rows) ids.add(row.id);
  }
  if (labels.size) {
    const rows = await db
      .select({ id: productLabelRelations.productId })
      .from(productLabelRelations)
      .where(inArray(productLabelRelations.labelId, [...labels]));
    for (const row of rows) ids.add(row.id);
  }
  return [...ids].sort((a, b) => a - b);
}
async function readChangedProducts(db: Database, ids: number[], namespace: SearchNamespace) {
  return db.transaction(async (tx) => {
    const sources = await tx
      .select(productFields)
      .from(products)
      .where(
        and(
          inArray(products.id, ids),
          namespace === PUBLIC_SEARCH ? eq(products.enabled, true) : undefined,
        ),
      );
    if (!sources.length) return new Map<number, MutableDocument>();
    const categories = await tx.select(categoryFields).from(productCategories);
    return projectDocuments(tx, sources, categories);
  });
}
function compatible(
  active: SearchGeneration | null,
  revision: string,
): active is SearchGeneration & { cursors: Cursors } {
  return (
    !!active && active.format === INDEX_FORMAT && active.revision === revision && !!active.cursors
  );
}
async function healthy(redis: Redis, active: SearchGeneration, namespace: SearchNamespace) {
  const keys = generationKeys(active.gen, namespace);
  return (await redis.exists(keys.masks, keys.lex, keys.refs)) === 3;
}
async function ensureGeneration(
  redis: Redis,
  namespace: SearchNamespace,
): Promise<SearchGeneration> {
  const db = getDatabase(),
    started = Date.now();
  for (;;) {
    const [raw, revision, dirty] = await redis.mget(
      namespace.active,
      namespace.revision,
      namespace.mutating,
    );
    const active = parseGeneration(raw),
      version = revision ?? "0";
    if (
      !dirty &&
      compatible(active, version) &&
      (await auditCursorState(db, active.cursors)) === "current"
    ) {
      if (!(await healthy(redis, active, namespace))) {
        await invalidateGeneration(redis, active.gen, namespace, raw);
        continue;
      }
      if ((await redis.set(namespace.prefix + "gc-tick", "1", "PX", 15000, "NX")) === "OK") {
        try {
          await verifyGeneration(redis, active.gen, active.count, namespace);
        } catch {
          // Do not retire a healthy generation simply because another worker
          // began an incremental update during this integrity check.
          const [after, writing] = await redis.mget(namespace.active, namespace.mutating);
          if (after === raw && !writing)
            await invalidateGeneration(redis, active.gen, namespace, raw);
          continue;
        }
        await cleanupRetired(redis, namespace);
      }
      return active;
    }
    if (Date.now() - started > WAIT_MS) throw Error("Search index refresh in progress");
    const token = randomUUID();
    if (!(await acquireBuild(redis, token, namespace))) {
      await sleep(100);
      continue;
    }
    try {
      const [latestRaw, latestRevision, writing] = await redis.mget(
        namespace.active,
        namespace.revision,
        namespace.mutating,
      );
      const latest = parseGeneration(latestRaw),
        revisionAtStart = latestRevision ?? "0";
      if (
        !writing &&
        compatible(latest, revisionAtStart) &&
        (await auditCursorState(db, latest.cursors)) !== "rewound" &&
        (await healthy(redis, latest, namespace))
      ) {
        const page = await db.transaction((tx) => readPage(tx, latest.cursors), {
          isolationLevel: "repeatable read",
        });
        if (cursorEqual(page.next, latest.cursors)) return latest;
        const ids = await affectedIds(db, page);
        if (!latestRaw || !(await beginIncremental(redis, token, latestRaw, latest.gen, namespace)))
          continue;
        let count = latest.count;
        // Failures retain the dirty marker and previous cursor, so no
        // request can use incomplete postings; retry repairs the index.
        for (let i = 0; i < ids.length; i += BATCH) {
          if (!(await renewBuild(redis, token, latest.gen, namespace)))
            throw Error("Search update lease lost");
          const batch = ids.slice(i, i + BATCH);
          const docs = await readChangedProducts(db, batch, namespace);
          count += await replaceGenerationBatch(
            redis,
            latest.gen,
            batch.map((id) => ({ id, doc: docs.get(id) ?? null })),
            namespace,
            token,
          );
        }
        if (!(await renewBuild(redis, token, latest.gen, namespace)))
          throw Error("Search update lease lost");
        await verifyGeneration(redis, latest.gen, count, namespace);
        const result = { ...latest, count, cursors: page.next };
        if (await publishGeneration(redis, token, result, namespace)) {
          if (!page.more) return result;
          continue;
        }
        continue;
      }
      await verifyCapacityPolicy(redis);
      await cleanupRetired(redis, namespace);
      const gen = randomUUID().replace(/-/g, "");
      try {
        const cursors = await initialCheckpoint(db);
        await createGeneration(redis, gen, namespace);
        const count = await build(db, redis, gen, token, namespace);
        if (!(await renewBuild(redis, token, gen, namespace)))
          throw Error("Search build lease lost");
        await verifyGeneration(redis, gen, count, namespace);
        const result = {
          gen,
          count,
          format: INDEX_FORMAT,
          builtAt: Date.now(),
          revision: revisionAtStart,
          cursors,
        };
        if (await publishGeneration(redis, token, result, namespace)) {
          // Changes during the full snapshot are replayed before query.
          continue;
        }
      } catch (error) {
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
 if not raw or raw~=ARGV[3] or redis.call("EXISTS",KEYS[3])~=0 then return 0 end
 local ok,v=pcall(cjson.decode,raw)
 if ok and v.gen==ARGV[1] then redis.call("DEL",KEYS[1]);redis.call("ZADD",KEYS[2],ARGV[2],ARGV[1]);return 1 end
 return 0
`;
async function invalidateGeneration(
  redis: Redis,
  gen: string,
  namespace: SearchNamespace,
  expected: string | null,
) {
  if (!expected) return;
  await redis.eval(
    INVALIDATE_MISSING,
    3,
    namespace.active,
    namespace.gc,
    namespace.mutating,
    gen,
    Date.now() + RETIRED_GRACE_MS,
    expected,
  );
}
export async function rankCatalogSearch(keyword: string, scope: "public" | "admin" = "public") {
  const namespace = scope === "admin" ? ADMIN_SEARCH : PUBLIC_SEARCH;
  const redis = getRedis();
  for (let attempt = 0; attempt < 4; attempt++) {
    const active = await ensureGeneration(redis, namespace);
    try {
      const [before, dirty] = await redis.mget(namespace.active, namespace.mutating);
      if (dirty || !sameGeneration(parseGeneration(before), active)) continue;
      const result = await searchRedisGeneration(redis, active.gen, keyword, namespace);
      const [after, writing] = await redis.mget(namespace.active, namespace.mutating);
      if (after === before && !writing) return result;
    } catch (error) {
      const [after, writing] = await redis.mget(namespace.active, namespace.mutating);
      if (writing || !sameGeneration(parseGeneration(after), active)) continue;
      if (
        !(error instanceof Error) ||
        !/unknown index|no such index|SEARCH_INDEX_NOT_FOUND|index not found/i.test(error.message)
      )
        throw error;
      await invalidateGeneration(redis, active.gen, namespace, after);
    }
  }
  throw Error("Search index changed during query");
}
function sameGeneration(a: SearchGeneration | null, b: SearchGeneration) {
  return (
    !!a &&
    a.gen === b.gen &&
    a.revision === b.revision &&
    a.count === b.count &&
    !!a.cursors &&
    !!b.cursors &&
    cursorEqual(a.cursors, b.cursors)
  );
}
