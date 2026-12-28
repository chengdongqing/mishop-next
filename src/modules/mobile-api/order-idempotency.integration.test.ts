import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vite-plus/test";
import { closeRedis, getRedis } from "@/infrastructure/redis";
import { authCacheNamespace } from "@/modules/auth/session-cache-namespace";
import { placeOnce } from "./order-idempotency";
import { ApiError } from "./errors";
const fixture = process.env.MISHOP_MOBILE_QA === "1";
it.skipIf(!fixture)(
  "isolated Redis idempotent order placement prevents duplicate concurrent execution",
  async () => {
    const redis = new URL(process.env.TEST_REDIS_URL!);
    const db = new URL(process.env.TEST_DATABASE_URL!);
    if (
      redis.hostname !== "127.0.0.1" ||
      redis.port === "6379" ||
      db.hostname !== "127.0.0.1" ||
      db.port === "3306" ||
      db.pathname !== "/mishop_test"
    )
      throw Error("Only isolated QA");
    vi.stubEnv("REDIS_URL", redis.toString());
    vi.stubEnv("DATABASE_URL", db.toString());
    vi.stubEnv("AUTH_CACHE_NAMESPACE", "mobile-idempotency-" + randomUUID());
    const prefix = "mishop:mobile:order-idempotency:v1:" + authCacheNamespace() + ":";
    const key = randomUUID();
    const intent = { addressId: 1, expected: [{ id: 1, skuId: 2, quantity: 1, price: "12.00" }] };
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const place = vi.fn(async () => {
      await held;
      return 88;
    });
    try {
      const first = placeOnce(7, key, intent, place);
      await vi.waitFor(() => expect(place).toHaveBeenCalledTimes(1));
      await expect(placeOnce(7, key, intent, place)).rejects.toMatchObject({
        code: "request_in_progress",
      });
      await expect(placeOnce(7, key, { ...intent, addressId: 2 }, place)).rejects.toMatchObject({
        code: "idempotency_conflict",
      });
      release();
      expect(await first).toBe(88);
      expect(await placeOnce(7, key, intent, place)).toBe(88);
      expect(place).toHaveBeenCalledTimes(1);
      expect(await placeOnce(8, key, intent, async () => 89)).toBe(89);
      const retry = randomUUID();
      await expect(
        placeOnce(7, retry, intent, async () => {
          throw new ApiError(409, "business_conflict");
        }),
      ).rejects.toMatchObject({ code: "business_conflict" });
      expect(await placeOnce(7, retry, intent, async () => 90)).toBe(90);
    } finally {
      release();
      const keys = await getRedis().keys(prefix + "*");
      if (keys.length) await getRedis().del(...keys);
      closeRedis();
      vi.unstubAllEnvs();
    }
  },
);
