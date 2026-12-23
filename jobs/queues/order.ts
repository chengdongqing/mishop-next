import { redisUrl } from "@/infrastructure/config";
import { Queue } from "bullmq";

export const orderQueueName = "order-queue";
type OrderQueue = Queue<{ orderId: number }>;
declare global {
  var mishopOrderQueue: OrderQueue | undefined;
}
export function getOrderQueue() {
  if (!globalThis.mishopOrderQueue) {
    const queue = new Queue<{ orderId: number }>(orderQueueName, {
      connection: {
        url: redisUrl(),
        maxRetriesPerRequest: 1,
        connectTimeout: 3000,
        commandTimeout: 5000,
      },
    });
    queue.on("error", (error) => console.error("订单队列连接异常", error.message));
    globalThis.mishopOrderQueue = queue;
  }
  return globalThis.mishopOrderQueue;
}
