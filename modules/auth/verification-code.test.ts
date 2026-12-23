import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vite-plus/test";
import { issueCode, consumeCode, sendCode } from "./verification-code";
import { getRedis } from "@/infrastructure/redis";

it("生产环境未配置发送服务时明确失败", async () => {
  vi.stubEnv("NODE_ENV", "production");
  try {
    expect((await sendCode("13800000000", "login")).success).toBe(false);
  } finally {
    vi.unstubAllEnvs();
  }
});

it.skipIf(!process.env.TEST_REDIS_URL)(
  "验证码限制重发、用途、用户和失败次数，并发只能消费一次",
  async () => {
    vi.stubEnv("REDIS_URL", process.env.TEST_REDIS_URL);
    try {
      const target = randomUUID();
      expect(await issueCode(target, "login", "123456")).toBe(true);
      expect(await issueCode(target, "reset", "123456")).toBe(false);
      expect(await consumeCode(target, "signup", "123456")).toBe(false);
      const consume = () => consumeCode(target, "login", "123456");
      expect((await Promise.all([consume(), consume()])).filter(Boolean)).toHaveLength(1);
      const second = randomUUID();
      expect(await issueCode(second, "change-7", "123456")).toBe(true);
      expect(await consumeCode(second, "change-8", "123456")).toBe(false);
      for (let i = 0; i < 5; i++)
        expect(await consumeCode(second, "change-7", "999999")).toBe(false);
      expect(await consumeCode(second, "change-7", "123456")).toBe(false);
    } finally {
      getRedis().disconnect();
      vi.unstubAllEnvs();
    }
  },
);
