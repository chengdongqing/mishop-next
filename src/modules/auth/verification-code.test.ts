import { randomUUID } from "node:crypto";
import { expect, it, vi } from "vite-plus/test";
import { issueCode, consumeCode, sendCode } from "./verification-code";
import { getRedis, closeRedis } from "@/infrastructure/redis";
import { deliverVerificationEmail, smtpConfig } from "./mail";

vi.mock("./mail", () => ({ deliverVerificationEmail: vi.fn(), smtpConfig: vi.fn() }));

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
      closeRedis();
      vi.unstubAllEnvs();
    }
  },
);

it.skipIf(!process.env.TEST_REDIS_URL)(
  "does not activate a code before delivery or after stale delivery completion",
  async () => {
    vi.stubEnv("REDIS_URL", process.env.TEST_REDIS_URL);
    vi.mocked(smtpConfig).mockReturnValue({
      host: "smtp.example.invalid",
      port: 587,
      secure: false,
      requireTLS: true,
      from: { address: "mail@example.invalid" },
      auth: undefined,
    });
    const redis = getRedis();
    try {
      for (const outcome of ["sent", "failed", "expired"] as const) {
        const target = randomUUID() + "@example.invalid";
        let activate: (code: string) => void = () => {};
        let finish: (ok: boolean) => void = () => {};
        const started = new Promise<string>((resolve) => {
          activate = resolve;
        });
        const waiting = new Promise<boolean>((resolve) => {
          finish = resolve;
        });
        vi.mocked(deliverVerificationEmail).mockImplementationOnce(async (_target, code) => {
          activate(code);
          return waiting;
        });
        const sending = sendCode(target, "login");
        const code = await Promise.race([
          started,
          sending.then(() => {
            throw Error("Delivery did not start");
          }),
        ]);
        expect(await consumeCode(target, "login", code)).toBe(false);
        if (outcome === "expired") await redis.del("auth:cooldown:" + target);
        finish(outcome !== "failed");
        expect((await sending).success).toBe(outcome === "sent");
        expect(await consumeCode(target, "login", code)).toBe(outcome === "sent");
        expect(await consumeCode(target, "login", code)).toBe(false);
      }
    } finally {
      closeRedis();
      vi.unstubAllEnvs();
    }
  },
);
