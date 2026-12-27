import { afterEach, expect, it, vi } from "vite-plus/test";
import { databaseUrl, redisUrl, paymentTimeoutMinutes } from "./config";

afterEach(() => vi.unstubAllEnvs());

it("加载模块时不创建客户端，首次调用才校验对应配置", async () => {
  vi.stubEnv("DATABASE_URL", undefined);
  vi.stubEnv("REDIS_URL", undefined);
  const { getDatabase } = await import("./database");
  const { getRedis, createSubscriber } = await import("./redis");
  const { getOrderQueue } = await import("@/jobs/queues/order");
  await import("@/jobs/workers/order");
  expect(getDatabase).toThrow("DATABASE_URL");
  for (const getter of [getRedis, createSubscriber, getOrderQueue])
    expect(getter).toThrow("REDIS_URL");
});

it("支持 MySQL 连接参数和 Redis TLS 库编号", () => {
  const mysql = "mysql://app:p%40ss@localhost:3306/shop?charset=utf8mb4";
  const redis = "rediss://localhost:6380/2";
  vi.stubEnv("DATABASE_URL", mysql);
  vi.stubEnv("REDIS_URL", redis);
  expect(databaseUrl()).toBe(mysql);
  expect(redisUrl()).toBe(redis);
});

it("无效配置只显示字段名，不输出凭据", () => {
  vi.stubEnv("DATABASE_URL", "mysql://app:secret@localhost/");
  vi.stubEnv("REDIS_URL", "redis://app:secret@localhost/not-a-number");
  expect(databaseUrl).toThrow(/^DATABASE_URL 格式无效$/);
  expect(redisUrl).toThrow(/^REDIS_URL 格式无效$/);
});

it("Web 与 Worker 使用同一个默认支付时限", () => {
  vi.stubEnv("PAYMENT_TIMEOUT", undefined);
  expect(paymentTimeoutMinutes()).toBe(30);
  vi.stubEnv("PAYMENT_TIMEOUT", "0.5");
  expect(paymentTimeoutMinutes()).toBe(0.5);
});
it.each(["", "-1", "0", "Infinity", "abc"])("拒绝无效支付时限 %s", (value) => {
  vi.stubEnv("PAYMENT_TIMEOUT", value);
  expect(paymentTimeoutMinutes).toThrow("PAYMENT_TIMEOUT");
});
