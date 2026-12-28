import Redis from "ioredis";
import { revokeRealtimeIdentity } from "@/infrastructure/realtime";
import { randomBytes } from "node:crypto";
import { redisUrl } from "@/infrastructure/config";
import type { Database, Transaction } from "@/infrastructure/database";
import { eq } from "drizzle-orm";
import { users } from "@/lib/schema";
import { authCacheNamespace } from "./session-cache-namespace";

export const SESSION_MAX_AGE = 30 * 24 * 60 * 60;
export const SESSION_IDLE_MS = 7 * 24 * 60 * 60 * 1000;
export const SESSION_TOUCH_MS = 5 * 60 * 1000;
const FENCE_MS = 31 * 24 * 60 * 60 * 1000;
const MUTATION_MS = 60_000;
const nonce = () => randomBytes(24).toString("hex");
type Connection = {
  redis: Redis;
  epoch: string | null;
  ready: Promise<string> | null;
  generation: number;
};
declare global {
  var mishopAuthCache: Connection | undefined;
}
function connection() {
  if (globalThis.mishopAuthCache) return globalThis.mishopAuthCache;
  const redis = new Redis(redisUrl(), {
    lazyConnect: false,
    enableOfflineQueue: false,
    maxRetriesPerRequest: 0,
    autoResendUnfulfilledCommands: false,
    connectTimeout: 1500,
    commandTimeout: 1500,
    retryStrategy: (n) => Math.min(1000, 100 * n),
  });
  const c: Connection = { redis, epoch: null, ready: null, generation: 0 };
  redis.on("error", () => {}); // fail closed; do not log credential-bearing URLs or request data.
  redis.on("close", () => {
    c.epoch = null;
    c.ready = null;
    c.generation++;
  });
  redis.on("ready", () => {
    const generation = ++c.generation;
    c.epoch = null;
    const pending = redis.info("server").then((info) => {
      const epoch = /^run_id:([a-f0-9]{40})\r?$/m.exec(info)?.[1];
      if (!epoch || generation !== c.generation || redis.status !== "ready")
        throw Error("Auth cache epoch unavailable");
      c.epoch = epoch;
      return epoch;
    });
    c.ready = pending;
    void pending.catch(() => {});
  });
  globalThis.mishopAuthCache = c;
  return c;
}
async function waitReady(c: Connection) {
  if (c.epoch && c.redis.status === "ready") return c.epoch;
  if (c.redis.status !== "ready") {
    await new Promise<void>((resolve, reject) => {
      const timer = setTimeout(() => {
        cleanup();
        reject(Error("Auth cache unavailable"));
      }, 1500);
      const ready = () => {
        cleanup();
        resolve();
      };
      function cleanup() {
        clearTimeout(timer);
        c.redis.off("ready", ready);
      }
      c.redis.once("ready", ready);
    });
  }
  if (!c.ready) throw Error("Auth cache unavailable");
  return c.ready;
}
type Keyset = {
  namespace: string;
  c: Connection;
  epoch: string;
  generation: number;
  gate: string;
  sid: (sid: string) => string;
};
async function keys(userId: number): Promise<Keyset> {
  const c = connection(),
    epoch = await waitReady(c),
    generation = c.generation;
  if (c.epoch !== epoch || c.redis.status !== "ready") throw Error("Auth cache unavailable");
  const namespace = authCacheNamespace();
  const prefix = `mishop:auth:v3:${namespace}:${epoch}:{${namespace}:${userId}}:`;
  return {
    namespace,
    c,
    epoch,
    generation,
    gate: prefix + "fence",
    sid: (sid) => prefix + "sid:" + sid,
  };
}
async function run(k: Keyset, fn: (redis: Redis) => Promise<unknown>) {
  if (k.c.epoch !== k.epoch || k.c.generation !== k.generation || k.c.redis.status !== "ready")
    throw Error("Auth cache disconnected");
  const result = await fn(k.c.redis);
  if (k.c.epoch !== k.epoch || k.c.generation !== k.generation || k.c.redis.status !== "ready")
    throw Error("Auth cache disconnected");
  return result;
}
const nowLua = `local t=redis.call('TIME'); local now=math.max(tonumber(ARGV[1]),tonumber(t[1])*1000+math.floor(tonumber(t[2])/1000)); `;
const lookupLua =
  nowLua +
  `
local f=redis.call('GET',KEYS[1]); if not f then f='r:'..ARGV[2];redis.call('SET',KEYS[1],f,'PX',ARGV[3]);end;
if string.sub(f,1,2)~='r:' then return {'blocked'} end;
local g,v,a,l,p,q=unpack(redis.call('HMGET',KEYS[2],'g','v','a','l','p','q'));
if not g or g~=f or v~=ARGV[4] then return {'miss',f,tostring(now)} end;
a=tonumber(a);l=tonumber(l);p=tonumber(p);q=tonumber(q) or 0;
if not a or not l or not p or now>=a or now>=l+tonumber(ARGV[5]) then return {'expired'} end;
l=math.max(l,now);redis.call('HSET',KEYS[2],'l',l);redis.call('PEXPIRE',KEYS[2],math.max(1,math.min(a-now,tonumber(ARGV[5]))));
if now-p>=tonumber(ARGV[6]) and q<=now then redis.call('HSET',KEYS[2],'q',now+30000);return {'touch',f,tostring(now)} end;
return {'hit',f,tostring(now)};
`;
const fillLua =
  nowLua +
  `
if redis.call('GET',KEYS[1])~=ARGV[2] or string.sub(ARGV[2],1,2)~='r:' then return 0 end;
local a=tonumber(ARGV[4]);local l=tonumber(ARGV[5]);if now>=a or now>=l+tonumber(ARGV[6]) then return 0 end;
local prior=redis.call('HMGET',KEYS[2],'g','v','a','l','p');if prior[1]==ARGV[2] and prior[2]==ARGV[3] then
 if now>=tonumber(prior[3]) or now>=tonumber(prior[4])+tonumber(ARGV[6]) then return 0 end;return 1;end;
redis.call('HSET',KEYS[2],'g',ARGV[2],'v',ARGV[3],'a',a,'l',l,'p',l,'q',0);
redis.call('PEXPIRE',KEYS[2],math.max(1,math.min(a-now,l+tonumber(ARGV[6])-now)));return 1;
`;
const ackLua = `if redis.call('GET',KEYS[1])~=ARGV[1] or redis.call('HGET',KEYS[2],'g')~=ARGV[1] or redis.call('HGET',KEYS[2],'v')~=ARGV[2] then return 0 end;local p=tonumber(redis.call('HGET',KEYS[2],'p') or '0');if ARGV[4]=='1' and p<tonumber(ARGV[3]) then redis.call('HSET',KEYS[2],'p',ARGV[3]);end;if tonumber(redis.call('HGET',KEYS[2],'q') or '0')==tonumber(ARGV[3])+30000 then redis.call('HSET',KEYS[2],'q',0) end;return 1;`;
const peekLua =
  nowLua +
  `local f=redis.call('GET',KEYS[1]);if f and string.sub(f,1,2)~='r:' then return {'blocked'} end;local g,v,a,l=unpack(redis.call('HMGET',KEYS[2],'g','v','a','l'));if not f or g~=f or v~=ARGV[2] then return {'miss'} end;if now>=tonumber(a) or now>=tonumber(l)+tonumber(ARGV[3]) then return {'expired'} end;return {'hit',l};`;
export type SessionLookup =
  | { status: "blocked" | "expired" }
  | { status: "hit" | "touch" | "miss"; fence: string; now: number; keys: Keyset };
export async function lookupSession(
  userId: number,
  version: number,
  sid: string,
): Promise<SessionLookup> {
  const k = await keys(userId);
  const row = (await run(k, (r) =>
    r.eval(
      lookupLua,
      2,
      k.gate,
      k.sid(sid),
      Date.now(),
      nonce(),
      FENCE_MS,
      version,
      SESSION_IDLE_MS,
      SESSION_TOUCH_MS,
    ),
  )) as string[];
  const status = row[0];
  if (status === "blocked" || status === "expired") return { status };
  if (status !== "hit" && status !== "touch" && status !== "miss")
    throw Error("Invalid auth cache result");
  return { status, fence: row[1], now: Number(row[2]), keys: k };
}
export async function fillSession(
  k: Keyset,
  sid: string,
  fence: string,
  version: number,
  absolute: number,
  last: number,
) {
  return (
    Number(
      await run(k, (r) =>
        r.eval(
          fillLua,
          2,
          k.gate,
          k.sid(sid),
          Date.now(),
          fence,
          version,
          absolute,
          last,
          SESSION_IDLE_MS,
        ),
      ),
    ) === 1
  );
}
export async function acknowledgeTouch(
  k: Keyset,
  sid: string,
  fence: string,
  version: number,
  now: number,
  persisted: boolean,
) {
  return (
    Number(
      await run(k, (r) =>
        r.eval(ackLua, 2, k.gate, k.sid(sid), fence, version, now, persisted ? 1 : 0),
      ),
    ) === 1
  );
}
export async function peekSession(userId: number, version: number, sid: string) {
  const k = await keys(userId);
  const result = (await run(k, (r) =>
    r.eval(peekLua, 2, k.gate, k.sid(sid), Date.now(), version, SESSION_IDLE_MS),
  )) as string[];
  return { status: result[0], last: result[1] ? Number(result[1]) : undefined };
}
export async function authCacheAvailable() {
  try {
    const k = await keys(0);
    return (await run(k, (r) => r.ping())) === "PONG";
  } catch {
    return false;
  }
}
/** Every security mutation obtains the same users row write lock used by cold cache fill. Set
 * a wall-clock-bounded pending fence BEFORE any committed mutation; stale cache entries/reads
 * have a different random generation. If Redis loses the fence during a DB transaction, a miss
 * still cannot refill until the DB lock has been released. Finalization is conditional on owner. */
export async function authMutation<T>(
  db: Database,
  work: (tx: Transaction, fenceUser: (id: number) => Promise<void>) => Promise<T>,
) {
  const fences = new Map<number, { k: Keyset; token: string }>();
  let committed = false;
  try {
    const result = await db.transaction((tx) =>
      work(tx, async (id) => {
        if (fences.has(id)) return;
        await tx.select({ id: users.id }).from(users).where(eq(users.id, id)).for("update");
        const k = await keys(id),
          token = "p:" + nonce();
        if ((await run(k, (r) => r.set(k.gate, token, "PX", MUTATION_MS))) !== "OK")
          throw Error("Auth revocation unavailable");
        fences.set(id, { k, token });
      }),
    );
    committed = true;
    return result;
  } finally {
    for (const { k, token } of fences.values())
      try {
        await run(k, (r) =>
          r.eval(
            `if redis.call('GET',KEYS[1])==ARGV[1] then redis.call('SET',KEYS[1],ARGV[2],'PX',ARGV[3]);return 1 end;return 0`,
            1,
            k.gate,
            token,
            "r:" + nonce(),
            FENCE_MS,
          ),
        );
      } catch {
        /* fail closed until bounded pending fence expires; never restore old generation */
      }
    if (committed) await Promise.all([...fences.keys()].map(revokeRealtimeIdentity));
  }
}
export async function closeAuthCache() {
  const c = globalThis.mishopAuthCache;
  globalThis.mishopAuthCache = undefined;
  c?.redis.disconnect();
}
