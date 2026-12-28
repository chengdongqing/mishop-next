import "server-only";
import { createHash } from "node:crypto";
import { getRedis } from "@/infrastructure/redis";
import { authCacheNamespace } from "@/modules/auth/session-cache-namespace";

/** Store only hashed subject identifiers, atomically assign expiry on each fixed window. */
const lua = `
local n=redis.call('INCR',KEYS[1])
if n==1 then redis.call('EXPIRE',KEYS[1],ARGV[1]) end
if n>tonumber(ARGV[2]) then return 0 end
return 1
`;
export async function admitted(scope: string, subject: string, max: number, seconds: number) {
  const key =
    "mishop:mobile:limit:" +
    authCacheNamespace() +
    ":" +
    scope +
    ":" +
    createHash("sha256").update(subject).digest("hex");
  return (await getRedis().eval(lua, 1, key, seconds, max)) === 1;
}
