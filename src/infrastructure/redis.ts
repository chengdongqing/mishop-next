import Redis from "ioredis";
import { redisUrl } from "./config";

declare global {
  var mishopRedis: Redis | undefined;
}

function connect(subscriber: boolean) {
  const client = new Redis(
    redisUrl(),
    subscriber
      ? { maxRetriesPerRequest: null }
      : { maxRetriesPerRequest: 1, connectTimeout: 3000, commandTimeout: 5000 },
  );
  client.on("error", (error) => console.error("Redis 连接异常", error.message));
  return client;
}

export function getRedis() {
  return (globalThis.mishopRedis ??= connect(false));
}

export function closeRedis() {
  const client = globalThis.mishopRedis;
  globalThis.mishopRedis = undefined;
  client?.disconnect();
}

// 订阅模式不允许执行普通命令，连接由 Socket 进程独占。
export function createSubscriber() {
  return connect(true);
}
