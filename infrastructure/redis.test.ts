import { it, expect, vi } from "vite-plus/test";
import { randomUUID } from "node:crypto";
import { once } from "node:events";
import { createSubscriber, getRedis } from "./redis";
import { getOrderQueue } from "@/jobs/queues/order";

it.skipIf(!process.env.TEST_REDIS_URL)(
  "验证独立订阅连接、命令复用与延迟任务入队",
  async () => {
    vi.stubEnv("REDIS_URL", process.env.TEST_REDIS_URL);
    const publisher = getRedis();
    const subscriber = createSubscriber();
    const queue = getOrderQueue();
    try {
      expect(getRedis()).toBe(publisher);
      expect(subscriber).not.toBe(publisher);
      expect(getOrderQueue()).toBe(queue);
      const channel = randomUUID();
      await subscriber.subscribe(channel);
      const message = once(subscriber, "message");
      await publisher.publish(channel, "paid");
      expect(await message).toEqual([channel, "paid"]);
      const job = await queue.add(
        "check-connection",
        { orderId: 1 },
        { delay: 60000, jobId: randomUUID() },
      );
      try {
        expect(await job.getState()).toBe("delayed");
      } finally {
        await job.remove();
      }
    } finally {
      subscriber.disconnect();
      publisher.disconnect();
      await queue.close();
      vi.unstubAllEnvs();
    }
  },
  15000,
);
