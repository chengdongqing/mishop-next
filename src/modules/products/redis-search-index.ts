import type Redis from "ioredis";
import {
  projectSearchDocument,
  signatures,
  han,
  MAX_SEARCH_QUERY,
  type SearchDocument,
} from "./search-engine";

import { PUBLIC_SEARCH, type SearchNamespace } from "./redis-search-keys";
export { SEARCH_PREFIX, SEARCH_KEYS } from "./redis-search-keys";
export const SCORE_TIERS = [
  1500, 1300, 1250, 1200, 1100, 1000, 900, 800, 720, 700, 600, 500, 420, 350, 270, 220, 160, 100, 1,
] as const;
export const INDEX_FORMAT = 4;
export const SHORT_PREFIX_MAX = 12;
export const RETIRED_GRACE_MS = 15_000;
export const ORPHAN_GRACE_MS = 600_000;
export const GEN_PATTERN = /^[a-f0-9]{32}$/;
export function generationKeys(gen: string, namespace: SearchNamespace = PUBLIC_SEARCH) {
  if (!GEN_PATTERN.test(gen)) throw Error("Invalid search generation");
  const base = namespace.prefix + "g:" + gen + ":";
  return {
    base,
    index: base + "products-index",
    lexIndex: base + "fuzzy-index",
    docs: base + "product:",
    fuzzy: base + "term:",
    lex: base + "long-vocabulary",
    masks: base + "score-masks",
  };
}
/** Tags are encoded as ASCII hex, never interpolated untrusted query syntax. */
export const tag = (value: string) => "t" + Buffer.from(value, "utf8").toString("hex");
export const prefixTag = (value: string) => "p" + Buffer.from(value, "utf8").toString("hex");
export function decodeTag(value: string) {
  if (!/^t(?:[0-9a-f]{2})+$/u.test(value)) throw Error("Invalid indexed tag");
  return Buffer.from(value.slice(1), "hex").toString("utf8");
}
const tierFor = (score: number) =>
  Math.max(
    0,
    SCORE_TIERS.findIndex((tier) => score >= tier),
  );
export function pipelineResult(result: Awaited<ReturnType<ReturnType<Redis["pipeline"]>["exec"]>>) {
  if (!result) throw Error("Search Redis pipeline unavailable");
  return result.map(([error, data]) => {
    if (error) throw error;
    return data;
  });
}
const MASK_SCRIPT = `
 for i=1,#ARGV,2 do
   local old=tonumber(redis.call("HGET",KEYS[1],ARGV[i]) or "0")
   redis.call("HSET",KEYS[1],ARGV[i],bit.bor(old,tonumber(ARGV[i+1])))
 end
 return #ARGV/2
`;
export async function createGeneration(
  redis: Redis,
  gen: string,
  namespace: SearchNamespace = PUBLIC_SEARCH,
) {
  const k = generationKeys(gen, namespace);
  // Register first so a process crash cannot leak an untracked index generation.
  await redis.zadd(namespace.gc, Date.now() + ORPHAN_GRACE_MS, gen);
  // Always present, including an empty catalog, for integrity verification.
  await redis.zadd(k.lex, 0, "");
  await redis.call(
    "FT.CREATE",
    k.index,
    "ON",
    "HASH",
    "PREFIX",
    "1",
    k.docs,
    "SCHEMA",
    "id",
    "NUMERIC",
    "SORTABLE",
    ...SCORE_TIERS.flatMap((score) => ["s" + score, "TAG", "SEPARATOR", ","]),
  );
  await redis.call(
    "FT.CREATE",
    k.lexIndex,
    "ON",
    "HASH",
    "PREFIX",
    "1",
    k.fuzzy,
    "SCHEMA",
    "term",
    "TAG",
    "SORTABLE",
    "sig",
    "TAG",
  );
}
/** Bounded per-batch projection: only this shard's terms and documents in Node.
 * Redis stores the term posting index and shared vocabulary/masks. */
export async function writeGenerationBatch(
  redis: Redis,
  gen: string,
  documents: readonly SearchDocument[],
  namespace: SearchNamespace = PUBLIC_SEARCH,
) {
  const k = generationKeys(gen, namespace),
    pipeline = redis.pipeline();
  const masks = new Map<string, number>(),
    fuzzy = new Set<string>(),
    longTerms = new Set<string>();
  for (const doc of documents) {
    const projection = projectSearchDocument(doc);
    const fields: Record<string, string> = { id: String(doc.id) };
    const grouped = new Map<number, string[]>();
    // Materialize exact/prefix keys once per product. Direct FT TAG lookup
    // avoids arbitrary wildcard expansion caps and large lexical fan-out.
    const indexed = new Map<string, number>();
    const add = (key: string, score: number) =>
      indexed.set(key, Math.max(indexed.get(key) ?? 0, score));
    for (const [term, score] of projection.terms) {
      add(tag(term), score);
      if (term.length > SHORT_PREFIX_MAX) longTerms.add(term);
      let prefix = "";
      // Han/Latin codepoints; no emoji or surrogate split.
      for (const character of Array.from(term)) {
        prefix += character;
        if (prefix === term || prefix.length > Math.min(MAX_SEARCH_QUERY, SHORT_PREFIX_MAX)) break;
        if (prefix.length >= 3 || (han.test(prefix) && prefix.length >= 2)) {
          const weighted = Math.min(720, Math.max(1, Math.floor(score * 0.77)));
          const exact = projection.terms.get(prefix);
          // Query always includes exact tags; don't store a redundant prefix
          // posting if its effective tier cannot improve this product.
          if (exact !== undefined && tierFor(exact) <= tierFor(weighted)) continue;
          add(prefixTag(prefix), weighted);
        }
      }
    }
    for (const [key, score] of indexed) {
      const tier = tierFor(score),
        bucket = grouped.get(tier) ?? [];
      bucket.push(key);
      grouped.set(tier, bucket);
      masks.set(key, (masks.get(key) ?? 0) | (1 << tier));
    }
    for (const [tier, values] of grouped) fields["s" + SCORE_TIERS[tier]] = values.join(",");
    for (const term of projection.fuzzyWords) fuzzy.add(term);
    pipeline.hset(k.docs + doc.id, fields);
  }
  const terms = [...masks.entries()];
  for (let i = 0; i < terms.length; i += 256) {
    const chunk = terms.slice(i, i + 256);
    pipeline.eval(MASK_SCRIPT, 1, k.masks, ...chunk.flatMap(([term, mask]) => [term, mask]));
  }
  const long = [...longTerms];
  for (let i = 0; i < long.length; i += 256)
    pipeline.zadd(k.lex, ...long.slice(i, i + 256).flatMap((term) => [0, term]));
  for (const term of fuzzy)
    pipeline.hset(k.fuzzy + tag(term), { term, sig: [...signatures(term)].map(tag).join(",") });
  pipelineResult(await pipeline.exec());
}
function infoMap(value: unknown): Map<string, unknown> {
  if (!Array.isArray(value)) throw Error("Invalid Search index info");
  const data = new Map<string, unknown>();
  for (let i = 0; i + 1 < value.length; i += 2) data.set(String(value[i]), value[i + 1]);
  return data;
}
export async function verifyGeneration(
  redis: Redis,
  gen: string,
  count: number,
  namespace: SearchNamespace = PUBLIC_SEARCH,
) {
  const k = generationKeys(gen, namespace);
  for (let attempt = 0; attempt < 20; attempt++) {
    const info = infoMap(await redis.call("FT.INFO", k.index));
    if (Number(info.get("hash_indexing_failures") ?? 0) > 0) throw Error("Search indexing failed");
    const fuzzy = infoMap(await redis.call("FT.INFO", k.lexIndex));
    if (Number(fuzzy.get("hash_indexing_failures") ?? 0) > 0)
      throw Error("Search fuzzy indexing failed");
    if (
      Number(info.get("num_docs")) === count &&
      Number(info.get("indexing") ?? 0) === 0 &&
      Number(fuzzy.get("indexing") ?? 0) === 0
    )
      return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw Error("Search generation index is incomplete");
}
export interface SearchGeneration {
  format: number;
  gen: string;
  revision: string;
  builtAt: number;
  count: number;
}
export function parseGeneration(raw: string | null): SearchGeneration | null {
  if (!raw) return null;
  try {
    const entry = JSON.parse(raw);
    if (
      !GEN_PATTERN.test(entry.gen) ||
      !/^\d+$/.test(entry.revision) ||
      !Number.isFinite(entry.builtAt) ||
      !Number.isSafeInteger(entry.count) ||
      entry.count < 0
    )
      return null;
    return {
      gen: entry.gen,
      revision: entry.revision,
      format: Number.isSafeInteger(entry.format) ? entry.format : 0,
      builtAt: entry.builtAt,
      count: entry.count,
    };
  } catch {
    return null;
  }
}
const RELEASE = `if redis.call("GET",KEYS[1])==ARGV[1] then return redis.call("DEL",KEYS[1]) else return 0 end`;
const RENEW = `if redis.call("GET",KEYS[1])~=ARGV[1] then return 0 end redis.call("PEXPIRE",KEYS[1],ARGV[2]); redis.call("ZADD",KEYS[2],ARGV[3],ARGV[4]); return 1`;
const PUBLISH = `
 if redis.call("GET",KEYS[1])~=ARGV[1] then return 0 end
 if (redis.call("GET",KEYS[2]) or "0")~=ARGV[2] then return 0 end
 local old=redis.call("GET",KEYS[3])
 if old then
   local ok,v=pcall(cjson.decode,old)
   if ok and type(v)=="table" and type(v.gen)=="string" and v.gen~=ARGV[4] then redis.call("ZADD",KEYS[4],ARGV[5],v.gen) end
 end
 redis.call("SET",KEYS[3],ARGV[3])
 redis.call("ZREM",KEYS[4],ARGV[4])
 return 1
`;
export const LOCK_MS = 60_000;
export async function acquireBuild(
  redis: Redis,
  token: string,
  namespace: SearchNamespace = PUBLIC_SEARCH,
) {
  return (await redis.set(namespace.lock, token, "PX", LOCK_MS, "NX")) === "OK";
}
export async function releaseBuild(
  redis: Redis,
  token: string,
  namespace: SearchNamespace = PUBLIC_SEARCH,
) {
  await redis.eval(RELEASE, 1, namespace.lock, token);
}
export async function renewBuild(
  redis: Redis,
  token: string,
  gen: string,
  namespace: SearchNamespace = PUBLIC_SEARCH,
) {
  return (
    Number(
      await redis.eval(
        RENEW,
        2,
        namespace.lock,
        namespace.gc,
        token,
        LOCK_MS,
        Date.now() + ORPHAN_GRACE_MS,
        gen,
      ),
    ) === 1
  );
}
export async function publishGeneration(
  redis: Redis,
  token: string,
  entry: SearchGeneration,
  namespace: SearchNamespace = PUBLIC_SEARCH,
) {
  return (
    Number(
      await redis.eval(
        PUBLISH,
        4,
        namespace.lock,
        namespace.revision,
        namespace.active,
        namespace.gc,
        token,
        entry.revision,
        JSON.stringify(entry),
        entry.gen,
        Date.now() + RETIRED_GRACE_MS,
      ),
    ) === 1
  );
}
async function dropIndex(redis: Redis, index: string) {
  try {
    await redis.call("FT.DROPINDEX", index, "DD");
  } catch (error) {
    if (
      !(error instanceof Error) ||
      !/unknown index|no such index|SEARCH_INDEX_NOT_FOUND|index not found/i.test(error.message)
    )
      throw error;
  }
}
async function removeGeneration(redis: Redis, gen: string, namespace: SearchNamespace) {
  const k = generationKeys(gen, namespace);
  // Check current pointer again; never delete current serving generation.
  if (parseGeneration(await redis.get(namespace.active))?.gen === gen) return;
  await dropIndex(redis, k.index);
  await dropIndex(redis, k.lexIndex);
  // Scope-only orphan cleanup if an index creation was interrupted.
  let cursor = "0";
  do {
    const [next, keys] = await redis.scan(cursor, "MATCH", k.base + "*", "COUNT", 200);
    if (keys.length) await redis.unlink(...keys);
    cursor = next;
  } while (cursor !== "0");
  await redis.zrem(namespace.gc, gen);
}
/** Deferred cleanup preserves in-flight searches across generation swaps. */
export async function cleanupRetired(redis: Redis, namespace: SearchNamespace = PUBLIC_SEARCH) {
  const expired = await redis.zrangebyscore(namespace.gc, 0, Date.now(), "LIMIT", 0, 2);
  for (const gen of expired) {
    if (!GEN_PATTERN.test(gen)) {
      await redis.zrem(namespace.gc, gen);
      continue;
    }
    try {
      await removeGeneration(redis, gen, namespace);
    } catch {
      /* next refresh retries */
    }
  }
}
