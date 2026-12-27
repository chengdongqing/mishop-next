import { expect, it, vi } from "vite-plus/test";
import { createLiveCommerceBatcher } from "./live-commerce-batcher";
it("merges overlapping IDs, caches hits and misses by ID, and expires display data", async () => {
  vi.useFakeTimers();
  try {
    const load = vi.fn(async (ids: number[]) => ids.filter((id) => id !== 3).map((id) => ({ id })));
    const b = createLiveCommerceBatcher(load);
    const a = b.read([3, 1, 1]);
    const c = b.read([2, 3]);
    await vi.advanceTimersByTimeAsync(2);
    expect(await a).toEqual([{ id: 1 }]);
    expect(await c).toEqual([{ id: 2 }]);
    expect(load).toHaveBeenCalledTimes(1);
    expect(new Set(load.mock.calls[0][0])).toEqual(new Set([1, 2, 3]));
    expect(await b.read([3, 2, 1])).toEqual([{ id: 1 }, { id: 2 }]);
    expect(load).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1000);
    const expired = b.read([1]);
    await vi.advanceTimersByTimeAsync(2);
    await expired;
    expect(load).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});

it("bounds pending requests and recovers from failed loads without stale results", async () => {
  vi.useFakeTimers();
  try {
    const load = vi.fn(async (ids: number[]) => ids.map((id) => ({ id })));
    load.mockRejectedValueOnce(Error("DB unavailable"));
    const b = createLiveCommerceBatcher(load, { maxEntries: 2 });
    const pending = expect(b.read([1, 2])).rejects.toThrow("DB unavailable");
    await expect(b.read([3])).rejects.toThrow("busy");
    expect(b.size()).toBe(2);
    await vi.advanceTimersByTimeAsync(2);
    await pending;
    expect(b.size()).toBe(0);
    const again = b.read([1, 3]);
    await vi.advanceTimersByTimeAsync(2);
    expect(await again).toEqual([{ id: 1 }, { id: 3 }]);
    const next = b.read([4]);
    await vi.advanceTimersByTimeAsync(2);
    expect(await next).toEqual([{ id: 4 }]);
    expect(b.size()).toBe(2);
  } finally {
    vi.useRealTimers();
  }
});
