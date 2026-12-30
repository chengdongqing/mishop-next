import type Redis from "ioredis";
import { createHash } from "node:crypto";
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
export const INDEX_FORMAT = 6;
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
    refs: base + "term-references",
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
// One document replacement, including its shared posting/vocabulary refcounts.
// Redis scripts are serialized, so readers never see half a document. The
// generation lease/dirty marker separately protects multi-document catch-up.
const REPLACE_DOCUMENT = `
 local tiers=cjson.decode(ARGV[1])
 local doc=cjson.decode(ARGV[2])
 local function posting(term,tier,delta)
   local ref=term..":"..tier
   local n=redis.call("HINCRBY",KEYS[3],ref,delta)
   if n<0 then error("Search posting reference is corrupt") end
   local mask=tonumber(redis.call("HGET",KEYS[2],term) or "0")
   local flag=bit.lshift(1,tier)
   if n<=0 then
     redis.call("HDEL",KEYS[3],ref)
     mask=bit.band(mask,bit.bnot(flag))
   else mask=bit.bor(mask,flag) end
   if mask==0 then redis.call("HDEL",KEYS[2],term)
   else redis.call("HSET",KEYS[2],term,mask) end
 end
 local function vocabulary(kind,term,delta,value)
   local ref=kind..":"..term
   local n=redis.call("HINCRBY",KEYS[3],ref,delta)
   if n<0 then error("Search vocabulary reference is corrupt") end
   if n<=0 then
     redis.call("HDEL",KEYS[3],ref)
     if kind=="long" then redis.call("ZREM",KEYS[4],term)
     else redis.call("DEL",ARGV[3]..term) end
   elseif kind=="long" then redis.call("ZADD",KEYS[4],0,term)
   elseif value then redis.call("HSET",ARGV[3]..term,"term",value.term,"sig",value.sig) end
 end
 local existed=redis.call("EXISTS",KEYS[1])
 if existed==1 and doc~=false and redis.call("HGET",KEYS[1],"_digest")==doc.digest then return 0 end
 if existed==1 then
   for i,field in ipairs(tiers) do
     local values=redis.call("HGET",KEYS[1],field)
     if values then for term in string.gmatch(values,"[^,]+") do posting(term,i-1,-1) end end
   end
   for _,term in ipairs(cjson.decode(redis.call("HGET",KEYS[1],"_long") or "[]")) do vocabulary("long",term,-1) end
   for _,term in ipairs(cjson.decode(redis.call("HGET",KEYS[1],"_fuzzy") or "[]")) do vocabulary("fuzzy",term,-1) end
   redis.call("DEL",KEYS[1])
 end
 if doc==false then return -existed end
 redis.call("HSET",KEYS[1],"id",doc.id,"_long",cjson.encode(doc.long),"_fuzzy",cjson.encode(doc.fuzzyKeys),"_digest",doc.digest)
 for i,values in pairs(doc.fields) do
   redis.call("HSET",KEYS[1],tiers[tonumber(i)+1],table.concat(values,","))
   for _,term in ipairs(values) do posting(term,tonumber(i),1) end
 end
 for _,term in ipairs(doc.long) do vocabulary("long",term,1) end
 for term,value in pairs(doc.fuzzy) do vocabulary("fuzzy",term,1,value) end
 return 1-existed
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
  await redis.hset(k.masks, "_", 0);
  await redis.hset(k.refs, "_", 0);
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
function indexedDocument(doc: SearchDocument) {
  const projection = projectSearchDocument(doc);
  const grouped: Record<string, string[]> = {};
  const indexed = new Map<string, number>();
  const longTerms = new Set<string>();
  const add = (key: string, score: number) =>
    indexed.set(key, Math.max(indexed.get(key) ?? 0, score));
  for (const [term, score] of projection.terms) {
    add(tag(term), score);
    if (term.length > SHORT_PREFIX_MAX) longTerms.add(term);
    let prefix = "";
    for (const character of Array.from(term)) {
      prefix += character;
      if (prefix === term || prefix.length > Math.min(MAX_SEARCH_QUERY, SHORT_PREFIX_MAX)) break;
      if (prefix.length >= 3 || (han.test(prefix) && prefix.length >= 2)) {
        const weighted = Math.min(720, Math.max(1, Math.floor(score * 0.77)));
        const exact = projection.terms.get(prefix);
        if (exact !== undefined && tierFor(exact) <= tierFor(weighted)) continue;
        add(prefixTag(prefix), weighted);
      }
    }
  }
  for (const [key, score] of indexed) (grouped[tierFor(score)] ??= []).push(key);
  const fuzzy = Object.fromEntries(
    [...projection.fuzzyWords].map((term) => [
      tag(term),
      { term, sig: [...signatures(term)].map(tag).join(",") },
    ]),
  );
  const data = {
    id: String(doc.id),
    fields: grouped,
    long: [...longTerms],
    fuzzy,
    fuzzyKeys: Object.keys(fuzzy),
  };
  return { ...data, digest: createHash("sha256").update(JSON.stringify(data)).digest("hex") };
}
const SCORE_FIELDS = JSON.stringify(SCORE_TIERS.map((score) => "s" + score));

/** Incremental replacement returns the net number of documents. Disabled or
 * deleted products have null projections in the applicable visibility scope. */
export async function replaceGenerationBatch(
  redis: Redis,
  gen: string,
  changes: readonly { id: number; doc: SearchDocument | null }[],
  namespace: SearchNamespace = PUBLIC_SEARCH,
  token?: string,
) {
  const k = generationKeys(gen, namespace),
    pipeline = redis.pipeline();
  for (const { id, doc } of changes) {
    // Guard every in-place write, including a process which woke after lease
    // expiration. Initial builders write a unique unpublished generation.
    const guard = token
      ? `if redis.call("GET",KEYS[5])~=ARGV[4] or redis.call("GET",KEYS[6])~=ARGV[5] then return redis.error_reply("Search lease lost") end
`
      : "";
    const keys = [
      k.docs + id,
      k.masks,
      k.refs,
      k.lex,
      ...(token ? [namespace.lock, namespace.mutating] : []),
    ];
    pipeline.eval(
      guard + REPLACE_DOCUMENT,
      keys.length,
      ...keys,
      SCORE_FIELDS,
      JSON.stringify(doc ? indexedDocument(doc) : false),
      k.fuzzy,
      ...(token ? [token, gen] : []),
    );
  }
  if (!changes.length) return 0;
  return pipelineResult(await pipeline.exec()).reduce<number>(
    (total, value) => total + Number(value),
    0,
  );
}

export async function writeGenerationBatch(
  redis: Redis,
  gen: string,
  documents: readonly SearchDocument[],
  namespace: SearchNamespace = PUBLIC_SEARCH,
) {
  await replaceGenerationBatch(
    redis,
    gen,
    documents.map((doc) => ({ id: doc.id, doc })),
    namespace,
  );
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
  cursors?: { edits: number; publication: number; taxonomy: number };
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
      ...(entry.cursors &&
      ["edits", "publication", "taxonomy"].every(
        (k) => Number.isSafeInteger(entry.cursors[k]) && entry.cursors[k] >= 0,
      )
        ? { cursors: entry.cursors }
        : {}),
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
 redis.call("DEL",KEYS[5])
 return 1
`;
const BEGIN_INCREMENTAL = `
 if redis.call("GET",KEYS[1])~=ARGV[1] or redis.call("GET",KEYS[2])~=ARGV[2] or redis.call("EXISTS",KEYS[3])~=0 then return 0 end
 redis.call("SET",KEYS[3],ARGV[3])
 return 1
`;
export async function beginIncremental(
  redis: Redis,
  token: string,
  raw: string,
  gen: string,
  namespace: SearchNamespace,
) {
  return (
    Number(
      await redis.eval(
        BEGIN_INCREMENTAL,
        3,
        namespace.lock,
        namespace.active,
        namespace.mutating,
        token,
        raw,
        gen,
      ),
    ) === 1
  );
}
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
        5,
        namespace.lock,
        namespace.revision,
        namespace.active,
        namespace.gc,
        namespace.mutating,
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
