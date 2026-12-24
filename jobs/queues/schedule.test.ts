import { it, expect, vi } from "vite-plus/test";
import { scheduleCancellation } from "./schedule";
const add = vi.hoisted(() => vi.fn());
vi.mock("./order", () => ({ getOrderQueue: () => ({ add }) }));

it("队列挂起时限制等待和积压，连接恢复后重新投递", async () => {
  vi.useFakeTimers();
  try {
    const job = Promise.withResolvers<void>();
    add.mockReturnValueOnce(job.promise).mockResolvedValue(undefined);
    const scheduled = scheduleCancellation(1, 60000);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await scheduled).toBe(false);
    expect(await scheduleCancellation(2, 60000)).toBe(false);
    expect(add).toHaveBeenCalledTimes(1);
    job.resolve();
    await job.promise;
    expect(await scheduleCancellation(3, 60000)).toBe(true);
  } finally {
    vi.useRealTimers();
  }
});
