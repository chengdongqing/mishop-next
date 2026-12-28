import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vite-plus/test";
import { getRedis, closeRedis } from "@/infrastructure/redis";
import { authCacheNamespace } from "@/modules/auth/session-cache-namespace";
import { mergeInput, mergeOnce } from "./cart-merge";
const fixture = process.env.MISHOP_MOBILE_QA === "1";
const make = (skuId: number) => ({ clientId: randomUUID(), skuId, quantity: 1 });
it("strictly bounds guest lines and rejects duplicate IDs, SKU and injected pricing", () => {
  const a = make(1),
    b = make(2);
  expect(mergeInput.safeParse({ items: [a, b] }).success).toBe(true);
  expect(mergeInput.safeParse({ items: [a, { ...b, skuId: a.skuId }] }).success).toBe(false);
  expect(mergeInput.safeParse({ items: [a, { ...b, clientId: a.clientId }] }).success).toBe(false);
  expect(mergeInput.safeParse({ items: [{ ...a, price: "0.01" }] }).success).toBe(false);
  expect(mergeInput.safeParse({ items: [{ ...a, quantity: 1000 }] }).success).toBe(false);
});
it.skipIf(!fixture)(
  "isolated Redis merges once, retains partial errors and refuses ambiguous re-add",
  async () => {
    const redis = new URL(process.env.TEST_REDIS_URL!),
      db = new URL(process.env.TEST_DATABASE_URL!);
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
    vi.stubEnv("AUTH_CACHE_NAMESPACE", "mobile-merge-" + randomUUID());
    const prefix = "mishop:mobile:cart-merge:v1:" + authCacheNamespace() + ":";
    const key = randomUUID(),
      lines = [make(1), make(2), make(3)];
    let release!: () => void;
    const held = new Promise<void>((r) => (release = r));
    const add = vi.fn(async (item: { skuId: number }) => {
      if (item.skuId === 1) {
        await held;
        return { ok: true } as const;
      }
      if (item.skuId === 2) return { ok: false, error: "商品库存不足" } as const;
      throw Error("sql outcome unknown");
    });
    try {
      const first = mergeOnce(7, key, lines, add);
      await vi.waitFor(() => expect(add).toHaveBeenCalledTimes(1));
      await expect(mergeOnce(7, key, lines, add)).rejects.toMatchObject({
        code: "request_in_progress",
      });
      await expect(mergeOnce(7, key, [{ ...lines[0], quantity: 2 }], add)).rejects.toMatchObject({
        code: "idempotency_conflict",
      });
      release();
      const result = await first;
      expect(result.map((x) => x.status)).toEqual(["merged", "rejected", "unknown"]);
      expect(await mergeOnce(7, key, lines, add)).toEqual(result);
      expect(await mergeOnce(7, randomUUID(), lines, add)).toEqual(result);
      expect(add).toHaveBeenCalledTimes(3);
      expect(
        (await mergeOnce(7, randomUUID(), [{ ...lines[0], quantity: 2 }], add))[0],
      ).toMatchObject({ status: "rejected", error: "idempotency_conflict" });
      expect((await mergeOnce(8, key, [lines[0]], async () => ({ ok: true })))[0].status).toBe(
        "merged",
      );
    } finally {
      release();
      const keys = await getRedis().keys(prefix + "*");
      if (keys.length) await getRedis().del(...keys);
      closeRedis();
      vi.unstubAllEnvs();
    }
  },
);
