import { it, expect, vi } from "vite-plus/test";
import { scheduleCancellation } from "./schedule";
const add = vi.hoisted(() => vi.fn());
vi.mock("./order", () => ({ getOrderQueue: () => ({ add }) }));

it("队列挂起时限制等待和积压，连接恢复后重新投递", async () => {
  vi.useFakeTimers();
  try {
    add.mockReset();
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

it("Redis 首次等待期间限制同时投递数，超时失败后释放容量", async () => {
  vi.useFakeTimers();
  const job = Promise.withResolvers<void>();
  try {
    add.mockReset().mockReturnValue(job.promise);
    const attempts = Array.from({ length: 100 }, (_, index) =>
      scheduleCancellation(index + 1, 60000),
    );
    expect(add).toHaveBeenCalledTimes(32);
    await vi.advanceTimersByTimeAsync(1500);
    expect(await Promise.all(attempts)).toEqual(Array.from({ length: 100 }, () => false));
    job.reject(new Error("Redis unavailable"));
    await vi.advanceTimersByTimeAsync(0);
    add.mockResolvedValue(undefined);
    expect(await scheduleCancellation(101, 60000)).toBe(true);
  } finally {
    job.resolve();
    vi.useRealTimers();
  }
});
