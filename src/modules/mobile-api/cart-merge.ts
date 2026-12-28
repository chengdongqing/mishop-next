import "server-only";
import { createHash, randomBytes } from "node:crypto";
import { z } from "zod";
import { cartInput } from "@/modules/cart/rules";
import { authCacheNamespace } from "@/modules/auth/session-cache-namespace";
import { getRedis } from "@/infrastructure/redis";
import { ApiError } from "./errors";

const identifier = /^[A-Za-z0-9._~-]{16,128}$/;
export const mergeInput = z.strictObject({
  items: z
    .array(
      cartInput
        .omit({ checked: true })
        .extend({
          clientId: z.string().regex(identifier),
          skuId: z.number().int().positive().max(2147483647),
          quantity: z.number().int().positive().max(999),
        })
        .strict(),
    )
    .min(1)
    .max(50)
    .refine(
      (items) =>
        new Set(items.map((x) => x.clientId)).size === items.length &&
        new Set(items.map((x) => x.skuId)).size === items.length,
    ),
});
type Item = z.infer<typeof mergeInput>["items"][number];
export type MergeResult = {
  clientId: string;
  skuId: number;
  status: "merged" | "rejected" | "unknown";
  error?: string;
};
const hash = (raw: string) => createHash("sha256").update(raw).digest("hex");
// A pending item is never silently retried. Even after process interruption,
// one cannot assert whether its original SQL transaction committed. Preserve
// the receipt for reconciliation; bounded retention is a documented contract.
const retention = 30 * 24 * 60 * 60;
const claim = `
if redis.call('EXISTS',KEYS[1])==0 then
 redis.call('HSET',KEYS[1],'digest',ARGV[1],'nonce',ARGV[2],'state','pending')
 redis.call('EXPIRE',KEYS[1],ARGV[3]);return {'new'}
end
if redis.call('HGET',KEYS[1],'digest')~=ARGV[1] then return {'conflict'} end
if redis.call('HGET',KEYS[1],'state')=='done' then return {'done',redis.call('HGET',KEYS[1],'result')} end
return {'pending'}`;
const complete = `
if redis.call('HGET',KEYS[1],'nonce')~=ARGV[1] or redis.call('HGET',KEYS[1],'state')~='pending' then return 0 end
redis.call('HSET',KEYS[1],'state','done','result',ARGV[2]);redis.call('EXPIRE',KEYS[1],ARGV[3]);return 1`;
function canonical(item: Item) {
  return {
    clientId: item.clientId,
    skuId: item.skuId,
    quantity: item.quantity,
    attributeRevision: item.attributeRevision ?? 1,
    flashItemId: item.flashItemId ?? null,
    flashUnitPrice: item.flashUnitPrice ?? null,
  };
}
async function begin(record: string, value: unknown) {
  const nonce = randomBytes(24).toString("hex");
  const response = await getRedis().eval(
    claim,
    1,
    record,
    hash(JSON.stringify(value)),
    nonce,
    retention,
  );
  if (!Array.isArray(response) || !["new", "done", "pending", "conflict"].includes(response[0]))
    throw new ApiError(503, "idempotency_unavailable");
  return { state: response[0] as string, receipt: response[1], nonce };
}
async function finish(record: string, nonce: string, result: unknown) {
  return (
    (await getRedis().eval(complete, 1, record, nonce, JSON.stringify(result), retention)) === 1
  );
}
const resultSchema = z.strictObject({
  clientId: z.string(),
  skuId: z.number(),
  status: z.enum(["merged", "rejected", "unknown"]),
  error: z.string().optional(),
});
export async function mergeOnce(
  userId: number,
  key: string | null,
  items: Item[],
  add: (item: Omit<Item, "clientId">) => Promise<{ ok: true } | { ok: false; error: string }>,
): Promise<MergeResult[]> {
  if (!key || !identifier.test(key)) throw new ApiError(400, "invalid_idempotency_key");
  const prefix = `mishop:mobile:cart-merge:v1:${authCacheNamespace()}:${userId}:`;
  const batch = prefix + "batch:" + hash(key);
  const job = await begin(
    batch,
    items.map(canonical).sort((a, b) => a.clientId.localeCompare(b.clientId)),
  );
  if (job.state === "conflict") throw new ApiError(409, "idempotency_conflict");
  if (job.state === "pending") throw new ApiError(409, "request_in_progress");
  if (job.state === "done") return z.array(resultSchema).parse(JSON.parse(job.receipt));
  const results: MergeResult[] = [];
  for (const item of items) {
    const { clientId, ...intent } = item;
    const base = { clientId, skuId: item.skuId };
    const record = prefix + "line:" + hash(clientId);
    let line: Awaited<ReturnType<typeof begin>>;
    try {
      line = await begin(record, canonical(item));
    } catch {
      results.push({ ...base, status: "unknown", error: "idempotency_unavailable" });
      continue;
    }
    if (line.state === "conflict") {
      results.push({ ...base, status: "rejected", error: "idempotency_conflict" });
      continue;
    }
    if (line.state === "pending") {
      results.push({ ...base, status: "unknown", error: "request_in_progress" });
      continue;
    }
    if (line.state === "done") {
      results.push(resultSchema.parse(JSON.parse(line.receipt)));
      continue;
    }
    let outcome: MergeResult;
    try {
      const added = await add(intent);
      outcome = added.ok
        ? { ...base, status: "merged" }
        : { ...base, status: "rejected", error: added.error };
    } catch {
      outcome = { ...base, status: "unknown", error: "reconcile_required" };
    }
    // A successful SQL mutation remains successful even if the receipt fails;
    // the pending record still prevents re-execution until reconciliation.
    try {
      await finish(record, line.nonce, outcome);
    } catch {
      console.warn("Mobile cart line receipt unavailable");
    }
    results.push(outcome);
  }
  try {
    await finish(batch, job.nonce, results);
  } catch {
    console.warn("Mobile cart merge receipt unavailable");
  }
  return results;
}
