import type Redis from "ioredis";
// Atomic global and per-account fixed-window admission. No inventory stored here.
// Failure is closed; normal checkout does not use this limiter.
const lua = `local a=redis.call('INCR',KEYS[1]); if a==1 then redis.call('PEXPIRE',KEYS[1],1000) end; local b=redis.call('INCR',KEYS[2]); if b==1 then redis.call('PEXPIRE',KEYS[2],1000) end; if a>20 or b>2 then return 0 end; return 1`;
export async function admitFlash(redis: Redis, userId: number) {
  try {
    return (
      Number(
        await redis.eval(
          lua,
          2,
          "mishop:flash:admission:global",
          `mishop:flash:admission:user:${userId}`,
        ),
      ) === 1
    );
  } catch {
    return false;
  }
}
