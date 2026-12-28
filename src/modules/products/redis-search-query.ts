import { PUBLIC_SEARCH, type SearchNamespace } from "./redis-search-keys";
import type Redis from "ioredis";
import {
  compact,
  latin,
  normalizeSearch,
  words,
  oneEdit,
  signatures,
  MAX_SEARCH_QUERY,
  type Posting,
  type RankedProduct,
} from "./search-engine";
import {
  generationKeys,
  SCORE_TIERS,
  tag,
  prefixTag,
  SHORT_PREFIX_MAX,
  decodeTag,
  pipelineResult,
} from "./redis-search-index";
const PAGE = 5000,
  TERM_PAGE = 128;
// Never return a silently truncated result; explicit degraded service if this
// single-project deployment eventually exceeds its bounded query envelope.
const MAX_MATCHES = 100_000,
  MAX_LONG_TERMS = 20_000,
  MAX_FUZZY = 2_000,
  MAX_QUERY_MS = 4000;
function merge(result: Posting, input: Posting, scale = 1, ceiling = Infinity) {
  for (const [id, score] of input) {
    const value = Math.max(1, Math.min(ceiling, Math.floor(score * scale)));
    if (value > (result.get(id) ?? 0)) result.set(id, value);
  }
  if (result.size > MAX_MATCHES) throw Error("Search candidate budget exceeded");
}
function intersect(groups: Posting[], scale = 1, ceiling = Infinity): Posting {
  const result: Posting = new Map();
  if (!groups.length || groups.some((group) => !group.size)) return result;
  const [first, ...rest] = groups.slice().sort((a, b) => a.size - b.size);
  for (const [id, score] of first) {
    if (rest.every((group) => group.has(id)))
      result.set(
        id,
        Math.min(
          ceiling,
          Math.round(
            ((score + rest.reduce((sum, p) => sum + p.get(id)!, 0)) / groups.length) * scale,
          ),
        ),
      );
  }
  return result;
}
type SearchJob = {
  index: string;
  query: string;
  sort: string;
  prefix: string;
  tier: number;
  offset: number;
  total?: number;
};
function args(job: SearchJob, timeout: number) {
  return [
    job.index,
    job.query,
    "NOCONTENT",
    "SORTBY",
    job.sort,
    "ASC",
    "LIMIT",
    String(job.offset),
    String(PAGE),
    "TIMEOUT",
    String(timeout),
    "DIALECT",
    "2",
  ];
}
function parsePage(raw: unknown, job: SearchJob) {
  if (!Array.isArray(raw) || !Number.isSafeInteger(Number(raw[0])) || Number(raw[0]) < 0)
    throw Error("Invalid Redis Search response");
  const total = Number(raw[0]),
    keys = raw.slice(1);
  if (
    total > MAX_MATCHES ||
    (job.total !== undefined && job.total !== total) ||
    keys.length !== Math.min(PAGE, total - job.offset) ||
    keys.some((key) => typeof key !== "string" || !key.startsWith(job.prefix))
  )
    throw Error("Incomplete Redis Search page");
  return { total, keys: keys as string[] };
}
class QueryContext {
  readonly k: ReturnType<typeof generationKeys>;
  private readonly deadline = Date.now() + MAX_QUERY_MS;
  private readonly exactCache = new Map<string, Promise<Posting>>();
  constructor(
    private readonly redis: Redis,
    gen: string,
    namespace: SearchNamespace,
  ) {
    this.k = generationKeys(gen, namespace);
  }
  private remaining() {
    const ms = this.deadline - Date.now();
    if (ms < 100) throw Error("Search deadline exceeded");
    return Math.min(3000, ms);
  }
  private async pages(jobs: SearchJob[], consume: (job: SearchJob, key: string) => void) {
    while (jobs.length) {
      const group = jobs.splice(0, 4),
        timeout = this.remaining(),
        started = Date.now();
      const pipe = this.redis.pipeline();
      for (const job of group) pipe.call("FT.SEARCH", ...args(job, timeout));
      const replies = pipelineResult(await pipe.exec());
      // With Redis ON_TIMEOUT RETURN, a timed-out query may be partial; reject
      // elapsed timeout rather than accept an apparently complete partial set.
      if (Date.now() - started >= timeout - 15) throw Error("Redis Search query timed out");
      for (let i = 0; i < group.length; i++) {
        const job = group[i],
          { total, keys } = parsePage(replies[i], job);
        for (const key of keys) consume(job, key);
        job.offset += keys.length;
        job.total = total;
        if (job.offset < total) jobs.push(job);
      }
    }
  }
  private async postings(terms: readonly string[]): Promise<Posting> {
    const result: Posting = new Map();
    if (!terms.length) return result;
    for (let start = 0; start < terms.length; start += TERM_PAGE) {
      const chunk = terms.slice(start, start + TERM_PAGE);
      this.remaining();
      const masks = await this.redis.hmget(this.k.masks, ...chunk);
      const fields = new Map<number, string[]>();
      for (let i = 0; i < chunk.length; i++) {
        const mask = Number(masks[i] ?? 0);
        for (let tier = 0; tier < SCORE_TIERS.length; tier++)
          if (mask & (1 << tier)) {
            const values = fields.get(tier) ?? [];
            values.push(chunk[i]);
            fields.set(tier, values);
          }
      }
      const jobs = [...fields].map(([tier, values]) => ({
        index: this.k.index,
        query: "@s" + SCORE_TIERS[tier] + ":{" + values.join("|") + "}",
        sort: "id",
        prefix: this.k.docs,
        tier,
        offset: 0,
      }));
      await this.pages(jobs, (job, key) => {
        const id = Number(key.slice(this.k.docs.length));
        if (!Number.isSafeInteger(id) || id <= 0) throw Error("Invalid indexed product identity");
        const score = SCORE_TIERS[job.tier];
        result.set(id, Math.max(result.get(id) ?? 0, score));
      });
      if (result.size > MAX_MATCHES) throw Error("Search candidate budget exceeded");
    }
    return result;
  }
  private exact(key: string) {
    let value = this.exactCache.get(key);
    if (!value) {
      value = this.postings([tag(key)]);
      this.exactCache.set(key, value);
    }
    return value;
  }
  /** Longer, specific prefixes are expanded with exact lex range pages
   * instead of materializing every long model suffix in each product hash. */
  private async longPrefix(key: string): Promise<Posting> {
    const result: Posting = new Map();
    let offset = 0;
    for (;;) {
      this.remaining();
      const terms = await this.redis.zrangebylex(
        this.k.lex,
        "[" + key,
        "[" + key + String.fromCodePoint(0x10ffff),
        "LIMIT",
        offset,
        TERM_PAGE,
      );
      if (!terms.length) break;
      offset += terms.length;
      if (offset > MAX_LONG_TERMS || terms.some((term) => !term.startsWith(key)))
        throw Error("Search long prefix budget exceeded");
      merge(result, await this.postings(terms.filter((term) => term !== key).map(tag)), 0.77, 720);
      if (terms.length < TERM_PAGE) break;
    }
    return result;
  }
  private async fuzzy(key: string): Promise<Posting> {
    const candidates = new Set<string>();
    const job = {
      index: this.k.lexIndex,
      query: "@sig:{" + [...signatures(key)].map(tag).join("|") + "}",
      sort: "term",
      prefix: this.k.fuzzy,
      tier: 0,
      offset: 0,
    };
    await this.pages([job], (_, result) => {
      const term = decodeTag(result.slice(this.k.fuzzy.length));
      if (oneEdit(key, term)) candidates.add(term);
      if (candidates.size > MAX_FUZZY) throw Error("Search fuzzy budget exceeded");
    });
    const result: Posting = new Map();
    merge(result, await this.postings([...candidates].map(tag)), 0.45, 270);
    return result;
  }
  async lookup(input: string) {
    const key = compact(input),
      result: Posting = new Map();
    if (!key) return result;
    if (key.length <= SHORT_PREFIX_MAX)
      merge(result, await this.postings([tag(key), prefixTag(key)]));
    else {
      merge(result, await this.exact(key));
      merge(result, await this.longPrefix(key));
    }
    if (!result.size && latin.test(key) && key.length >= 4 && key.length <= 32)
      merge(result, await this.fuzzy(key));
    return result;
  }
  async compound(key: string): Promise<Posting> {
    const result: Posting = new Map();
    if (!latin.test(key) || key.length < 6 || key.length > 40) return result;
    const parts = new Set<string>();
    for (let i = 0; i < key.length; i++)
      for (let j = i + 3; j <= key.length; j++) parts.add(key.slice(i, j));
    const list = [...parts],
      known = new Set<string>();
    for (let i = 0; i < list.length; i += TERM_PAGE) {
      const chunk = list.slice(i, i + TERM_PAGE),
        masks = await this.redis.hmget(this.k.masks, ...chunk.map(tag));
      masks.forEach((value, index) => {
        if (value) known.add(chunk[index]);
      });
    }
    const combine = async (terms: string[]) => {
      if (terms.every((term) => known.has(term)))
        merge(
          result,
          intersect(await Promise.all(terms.map((term) => this.exact(term))), 0.8, 520),
        );
    };
    for (let i = 3; i <= key.length - 3; i++) await combine([key.slice(0, i), key.slice(i)]);
    if (!result.size)
      for (let i = 3; i <= key.length - 6; i++)
        for (let j = i + 3; j <= key.length - 3; j++)
          await combine([key.slice(0, i), key.slice(i, j), key.slice(j)]);
    return result;
  }
}
export async function searchRedisGeneration(
  redis: Redis,
  gen: string,
  raw: string,
  namespace: SearchNamespace = PUBLIC_SEARCH,
): Promise<RankedProduct[]> {
  const normalized = normalizeSearch(raw.slice(0, MAX_SEARCH_QUERY));
  if (!normalized) return [];
  const tokens = [...new Set(words(normalized))];
  if (!tokens.length) return [];
  const context = new QueryContext(redis, gen, namespace);
  const cache = new Map<string, Promise<Posting>>();
  const lookup = (value: string) => {
    const key = compact(value);
    let found = cache.get(key);
    if (!found) cache.set(key, (found = context.lookup(key)));
    return found;
  };
  const full = await lookup(normalized);
  const postings: Posting[] = [];
  for (const word of tokens) {
    const result = await lookup(word);
    postings.push(result);
    if (!result.size) break;
  }
  const merged =
    postings.length === tokens.length ? intersect(postings) : new Map<number, number>();
  if (!merged.size && !full.size && tokens.length === 1)
    merge(merged, await context.compound(compact(normalized)));
  for (const [id, score] of full)
    merged.set(id, Math.max(merged.get(id) ?? 0, score) + (tokens.length > 1 ? 80 : 0));
  if (merged.size > MAX_MATCHES) throw Error("Search candidate budget exceeded");
  return [...merged]
    .map(([id, score]) => ({ id, score }))
    .sort((a, b) => b.score - a.score || b.id - a.id);
}
