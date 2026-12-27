import { expect, it, vi } from "vite-plus/test";
import { getRedis } from "@/infrastructure/redis";
import { reserveChinaState, restoreChinaCallback } from "./china-oauth-state";
import { WECHAT_AUTHORIZE } from "./china-oauth-protocol";
import { chinaCallback, type WechatLoginConfig } from "./china-oauth-config";
it.skipIf(process.env.MISHOP_AUTH_FIXTURE !== "1" || !process.env.TEST_REDIS_URL)(
  "真实隔离 Redis CAS：错误 cookie 不删除；并发回调只能取走一次，TTL 有效",
  async () => {
    const url = new URL(process.env.TEST_REDIS_URL!);
    if (url.hostname !== "127.0.0.1" || url.port === "6379" || url.protocol !== "redis:")
      throw Error("not disposable fixture");
    vi.stubEnv("REDIS_URL", url.toString());
    const cfg: WechatLoginConfig = {
      provider: "wechat",
      appId: "wx0123456789abcdef",
      secret: "0123456789abcdef0123456789abcdef",
      origin: "https://shop.example.com",
    };
    try {
      const start =
        WECHAT_AUTHORIZE +
        "?" +
        new URLSearchParams({
          appid: cfg.appId,
          redirect_uri: chinaCallback(cfg),
          state: "fixture-full-state",
        });
      const short = new URL(
        await reserveChinaState(cfg, start, "fixture-cookie-a"),
      ).searchParams.get("state")!;
      const key = "auth:oauth-state:wechat:" + short;
      expect(await getRedis().ttl(key)).toBeGreaterThanOrEqual(895);
      const callback = new URL(
        chinaCallback(cfg) + "?" + new URLSearchParams({ code: "fixture-code", state: short }),
      );
      expect(await restoreChinaCallback(cfg, callback, "fixture-cookie-b")).toBeNull();
      const result = await Promise.all([
        restoreChinaCallback(cfg, callback, "fixture-cookie-a"),
        restoreChinaCallback(cfg, callback, "fixture-cookie-a"),
      ]);
      expect(result.filter(Boolean)).toHaveLength(1);
      expect(await getRedis().ttl(key)).toBe(-2);
    } finally {
      getRedis().disconnect();
      vi.unstubAllEnvs();
    }
  },
);
