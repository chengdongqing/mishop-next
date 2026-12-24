import { getOrderQueue } from "./order";

// Redis 初次连接可能一直等待。任一超时投递尚未结束时，后续订单交给补查。
const stalled = new Set<Promise<unknown>>();
export async function scheduleCancellation(orderId: number, delay: number) {
  if (stalled.size) return false;
  const job = getOrderQueue().add(
    "cancelOrder",
    { orderId },
    {
      delay,
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
    },
  );
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      stalled.add(job);
      resolve(false);
    }, 1500);
  });
  try {
    return await Promise.race([job.then(() => true), deadline]);
  } finally {
    clearTimeout(timer);
    if (stalled.has(job)) {
      const resume = () => {
        stalled.delete(job);
      };
      void job.then(resume, resume);
    }
  }
}
