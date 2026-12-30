import "server-only";
import { randomBytes } from "node:crypto";
import { getRedis } from "@/infrastructure/redis";
import { admitted } from "@/modules/mobile-api/admission";

const active = "mishop:customization:buyer-upload:active";
const acquire = `
local now=tonumber(ARGV[1])
redis.call('ZREMRANGEBYSCORE',KEYS[1],'-inf',now)
if redis.call('ZCARD',KEYS[1])>=tonumber(ARGV[2]) then return 0 end
redis.call('ZADD',KEYS[1],now+tonumber(ARGV[3]),ARGV[4])
redis.call('PEXPIRE',KEYS[1],tonumber(ARGV[3]))
return 1
`;
/** Apply a global request budget before reading or decoding the multipart body.
 * It cannot be evaded by rotating browser cookies or spoofing forwarded IPs.
 * A bounded distributed lease also limits simultaneous image processing. */
export async function acquireBuyerUploadLease() {
  if (!(await admitted("buyer-upload", "all", 60, 60))) return null;
  const redis = getRedis();
  const id = randomBytes(16).toString("hex");
  if ((await redis.eval(acquire, 1, active, Date.now(), 4, 120_000, id)) !== 1) return null;
  return async () => {
    await redis.zrem(active, id);
  };
}
