import "server-only";
import { createHash, randomBytes, randomInt, timingSafeEqual } from "node:crypto";
import { getRedis } from "@/infrastructure/redis";
import { authCacheNamespace } from "@/modules/auth/session-cache-namespace";
import { safeDevice, type DeviceInfo } from "@/modules/auth/device-info";
import { sessionId } from "@/modules/auth/device-sessions";
import type { MobilePrincipal } from "./context";

export type ChallengeKind = "qr" | "oauth";
export const validChallenge = (value: unknown): value is string =>
  typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
export const hashProof = (value: string) => createHash("sha256").update(value).digest("hex");
export function challengeKey(kind: ChallengeKind, id: string) {
  return "mishop:mobile:challenge:v1:" + authCacheNamespace() + ":" + kind + ":" + id;
}
const creation = `
if redis.call('EXISTS', KEYS[1]) ~= 0 then return 0 end
redis.call('HSET',KEYS[1], 'proof',ARGV[1], 'code',ARGV[2], 'status','pending', 'device',ARGV[3], 'origin',ARGV[4], 'expiresAt',ARGV[5], 'attempts','0', 'provider',ARGV[7])
redis.call('EXPIRE',KEYS[1],ARGV[6])
return 1`;
const approval = `
if redis.call('HGET',KEYS[1],'status') ~= 'pending' then return 'unavailable' end
if redis.call('HGET',KEYS[1],'code') ~= ARGV[1] then
 if redis.call('HINCRBY',KEYS[1],'attempts',1)>=5 then redis.call('DEL',KEYS[1]) end
 return 'mismatch'
end
redis.call('HSET',KEYS[1], 'status','approved', 'userId',ARGV[2], 'version',ARGV[3], 'sid',ARGV[4])
redis.call('HDEL',KEYS[1],'code')
return 'approved'`;
const consumption = `
if redis.call('HGET',KEYS[1],'proof')~=ARGV[1] then return {} end
local status=redis.call('HGET',KEYS[1],'status')
if status=='pending' then return {'pending'} end
if status~='approved' then return {} end
local result=redis.call('HMGET',KEYS[1],'userId','version','sid')
redis.call('DEL',KEYS[1])
return {'approved',result[1],result[2],result[3]}`;

export async function reserveChallenge(
  kind: ChallengeKind,
  proofHash: string,
  device: DeviceInfo,
  origin: string,
  ttlSeconds: number,
  provider = "",
) {
  if (!validChallenge(proofHash)) throw Error("Invalid security proof");
  const id = randomBytes(32).toString("hex");
  // Kept separate from the public challenge URL and never included in inspect.
  const code = randomInt(100000, 1000000).toString();
  const expiresAt = new Date(Date.now() + ttlSeconds * 1000).toISOString();
  if (
    (await getRedis().eval(
      creation,
      1,
      challengeKey(kind, id),
      proofHash,
      code,
      JSON.stringify(safeDevice(device)),
      origin,
      expiresAt,
      ttlSeconds,
      provider,
    )) !== 1
  )
    throw Error("Could not reserve login challenge");
  return { id, code, expiresAt };
}
function matchesProof(stored: string | undefined, proofHash: string | undefined) {
  return (
    validChallenge(stored) &&
    validChallenge(proofHash) &&
    timingSafeEqual(Buffer.from(stored, "hex"), Buffer.from(proofHash, "hex"))
  );
}
type ChallengeInfo = {
  status: "pending" | "approved";
  device: DeviceInfo;
  origin: string;
  expiresAt: string;
  provider?: string;
};
export async function inspectChallenge(
  kind: ChallengeKind,
  id: string,
  proofHash?: string,
  requireProof = false,
): Promise<ChallengeInfo | null> {
  if (!validChallenge(id) || (requireProof && !validChallenge(proofHash))) return null;
  const data = await getRedis().hgetall(challengeKey(kind, id));
  if (requireProof && !matchesProof(data.proof, proofHash)) return null;
  if (data.status !== "pending" && data.status !== "approved") return null;
  if (!data.origin || !data.device || !data.expiresAt || Date.parse(data.expiresAt) <= Date.now())
    return null;
  return {
    status: data.status,
    device: safeDevice(JSON.parse(data.device)),
    origin: data.origin,
    expiresAt: data.expiresAt,
    ...(data.provider ? { provider: data.provider } : {}),
  };
}
export async function approveChallenge(
  kind: ChallengeKind,
  id: string,
  code: string,
  principal: MobilePrincipal,
) {
  if (!validChallenge(id) || !/^\d{6}$/.test(code)) return "unavailable";
  // All state transitions and wrong-code attempts are atomic.
  return getRedis().eval(
    approval,
    1,
    challengeKey(kind, id),
    code,
    principal.userId,
    principal.version,
    principal.sessionId,
  );
}
export async function exchangeChallenge(
  kind: ChallengeKind,
  id: string,
  proofHash: string | undefined,
): Promise<{ status: "pending" } | { status: "approved"; principal: MobilePrincipal } | null> {
  if (!validChallenge(id) || !validChallenge(proofHash)) return null;
  const values = await getRedis().eval(consumption, 1, challengeKey(kind, id), proofHash);
  if (!Array.isArray(values)) return null;
  if (values.length === 1 && values[0] === "pending") return { status: "pending" };
  if (values.length !== 4 || values[0] !== "approved") return null;
  const [, rawId, rawVersion, rawSid] = values;
  const userId = Number(rawId),
    version = Number(rawVersion),
    sid = sessionId(rawSid);
  if (
    !Number.isSafeInteger(userId) ||
    userId < 1 ||
    !Number.isSafeInteger(version) ||
    version < 1 ||
    !sid
  )
    return null;
  return { status: "approved", principal: { userId, version, sessionId: sid } };
}
