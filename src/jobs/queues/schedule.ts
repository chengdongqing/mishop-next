import { getOrderQueue } from "./order";

const maxPendingCancellations = 32;
let pendingCancellations = 0;
let stalledCancellations = 0;

export async function scheduleCancellation(orderId: number, delay: number) {
  // Redis 初次连接可能一直等待。限制进程内积压，未投递的订单由 Worker 补查。
  if (stalledCancellations || pendingCancellations >= maxPendingCancellations) return false;
  const job = getOrderQueue().add(
    "cancelOrder",
    { orderId },
    {
      delay,
      attempts: 3,
      backoff: { type: "exponential", delay: 1000 },
    },
  );
  pendingCancellations++;
  let stalled = false;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const deadline = new Promise<false>((resolve) => {
    timer = setTimeout(() => {
      stalled = true;
      stalledCancellations++;
      resolve(false);
    }, 1500);
  });
  const scheduled = job.finally(() => {
    pendingCancellations--;
    if (stalled) stalledCancellations--;
  });
  try {
    return await Promise.race([scheduled.then(() => true), deadline]);
  } finally {
    clearTimeout(timer);
  }
}
