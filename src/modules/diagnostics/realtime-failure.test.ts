import { expect, it, vi } from "vite-plus/test";
import { isRealtimeProxyRefused, createRetryWindow } from "./realtime-failure";
const refused = Object.assign(new Error("secret"), { code: "ECONNREFUSED" });
it("classifies configured local socket proxy only; untrusted destinations and other errors are not relabeled", () => {
  expect(
    isRealtimeProxyRefused(
      "Failed to proxy http://127.0.0.1:4321/socket.io/?auth=secret",
      refused,
      4321,
    ),
  ).toBe(true);
  expect(
    isRealtimeProxyRefused("Failed to proxy http://127.0.0.1:4321/socket.io/", refused, 3101),
  ).toBe(false);
  expect(isRealtimeProxyRefused("Failed to proxy http://127.0.0.1:4321/api", refused, 4321)).toBe(
    false,
  );
  expect(
    isRealtimeProxyRefused("Failed to proxy http://another.example:4321/socket.io/", refused, 4321),
  ).toBe(false);
  expect(
    isRealtimeProxyRefused(
      "Failed to proxy http://127.0.0.1:4321/socket.io/",
      new TypeError("internal"),
      4321,
    ),
  ).toBe(false);
});
it("retains immediate first failure and cumulative retry count with actual event times", () => {
  vi.useFakeTimers();
  const emit = vi.fn(),
    retry = createRetryWindow(emit);
  try {
    vi.setSystemTime(100000);
    retry();
    expect(emit).toHaveBeenCalledWith({ occurrences: 1, firstAt: 100000, at: 100000 });
    vi.advanceTimersByTime(11000);
    retry();
    vi.advanceTimersByTime(11000);
    retry();
    expect(emit).toHaveBeenCalledTimes(1);
    vi.advanceTimersByTime(38000);
    expect(emit).toHaveBeenLastCalledWith({ occurrences: 2, firstAt: 111000, at: 122000 });
    expect(emit).toHaveBeenCalledTimes(2);
  } finally {
    vi.useRealTimers();
  }
});
