import "server-only";
import { randomBytes, createHash } from "node:crypto";
import { getRedis } from "@/infrastructure/redis";
import { authCacheNamespace } from "@/modules/auth/session-cache-namespace";
import { ApiError } from "./errors";
import type { CheckoutLine } from "@/modules/cart/rules";

const claim = `
if redis.call('EXISTS',KEYS[1])==0 then
 redis.call('HSET',KEYS[1],'digest',ARGV[1],'nonce',ARGV[2],'state','pending')
 redis.call('EXPIRE',KEYS[1],600)
 return {'new'}
end
if redis.call('HGET',KEYS[1],'digest')~=ARGV[1] then return {'conflict'} end
if redis.call('HGET',KEYS[1],'state')=='done' then return {'done',redis.call('HGET',KEYS[1],'orderId')} end
return {'pending'}`;
const complete = `
if redis.call('HGET',KEYS[1],'nonce')~=ARGV[1] or redis.call('HGET',KEYS[1],'state')~='pending' then return 0 end
redis.call('HSET',KEYS[1],'state','done','orderId',ARGV[2])
redis.call('EXPIRE',KEYS[1],86400)
return 1`;
const release = `
if redis.call('HGET',KEYS[1],'nonce')~=ARGV[1] or redis.call('HGET',KEYS[1],'state')~='pending' then return 0 end
return redis.call('DEL',KEYS[1])`;
const hash = (value: string) => createHash("sha256").update(value).digest("hex");
type CheckoutIntent = { addressId: number; expected: CheckoutLine[] };

/** Idempotency is transport-level only. The original order transaction still
 * owns all stock reservations and atomically consumes selected cart lines.
 * Pending/unknown results are never retried blindly; if a request loses its
 * response and Redis is unavailable, reconcile via the owner orders list. */
export async function placeOnce(
  userId: number,
  key: string | null,
  intent: CheckoutIntent,
  place: () => Promise<number>,
) {
  if (key === null) return place();
  if (!/^[A-Za-z0-9._~-]{16,128}$/.test(key)) throw new ApiError(400, "invalid_idempotency_key");
  const digest = hash(
    JSON.stringify({
      addressId: intent.addressId,
      expected: [...intent.expected].sort((a, b) => a.id - b.id),
    }),
  );
  const redis = getRedis();
  const record =
    "mishop:mobile:order-idempotency:v1:" + authCacheNamespace() + ":" + userId + ":" + hash(key);
  const nonce = randomBytes(24).toString("hex");
  const reserved = await redis.eval(claim, 1, record, digest, nonce);
  if (!Array.isArray(reserved)) throw new ApiError(503, "idempotency_unavailable");
  if (reserved[0] === "conflict") throw new ApiError(409, "idempotency_conflict");
  if (reserved[0] === "pending") throw new ApiError(409, "request_in_progress");
  if (reserved[0] === "done") {
    const orderId = Number(reserved[1]);
    if (!Number.isSafeInteger(orderId) || orderId < 1)
      throw new ApiError(503, "idempotency_unavailable");
    return orderId;
  }
  if (reserved[0] !== "new") throw new ApiError(503, "idempotency_unavailable");
  let orderId: number;
  try {
    orderId = await place();
  } catch (error) {
    // Known pre-commit rejection can safely release. Unexpected faults retain
    // the lease for reconciliation instead of triggering duplicate placement.
    if (error instanceof ApiError && error.status === 409)
      await redis.eval(release, 1, record, nonce).catch(() => {});
    throw error;
  }
  // An order already committed is authoritative even if recording its retry
  // result fails. Never tell the client the successful order did not exist.
  try {
    await redis.eval(complete, 1, record, nonce, orderId);
  } catch {
    console.warn("Mobile order retry record unavailable");
  }
  return orderId;
}
