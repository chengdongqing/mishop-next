import { expect, it, vi } from "vite-plus/test";
import { LatestBuildQueue, shouldAutoBuild } from "./build-queue";
it("debounces rapid edits, aborts a running stale worker and only emits latest result", async () => {
  vi.useFakeTimers();
  try {
    const queue = new LatestBuildQueue();
    const callbacks = { start: vi.fn(), success: vi.fn(), failure: vi.fn(), finish: vi.fn() };
    const oldest = vi.fn(async () => "old");
    queue.submit(oldest, callbacks, 600);
    await vi.advanceTimersByTimeAsync(300);
    let releaseOld!: (value: string) => void;
    let oldSignal: AbortSignal | undefined;
    queue.submit(
      (signal) => {
        oldSignal = signal;
        return new Promise((resolve) => {
          releaseOld = resolve;
        });
      },
      callbacks,
      600,
    );
    await vi.advanceTimersByTimeAsync(599);
    expect(oldest).not.toHaveBeenCalled();
    expect(callbacks.start).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(callbacks.start).toHaveBeenCalledTimes(1);
    queue.submit(async () => "latest", callbacks, 600);
    expect(oldSignal?.aborted).toBe(true);
    releaseOld("ignored");
    await Promise.resolve();
    expect(callbacks.success).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(600);
    expect(callbacks.success).toHaveBeenCalledExactlyOnceWith("latest");
    expect(callbacks.finish).toHaveBeenCalledTimes(1);
    queue.submit(async () => "off", callbacks, 600);
    queue.cancel();
    await vi.advanceTimersByTimeAsync(600);
    expect(callbacks.success).toHaveBeenCalledTimes(1);
  } finally {
    vi.useRealTimers();
  }
});
it("failed build reports error without clearing prior successful output", async () => {
  const queue = new LatestBuildQueue();
  let output = "successful previous";
  const failure = vi.fn();
  queue.submit(
    async () => {
      throw Error("syntax");
    },
    {
      start: () => {},
      success: (value) => {
        output = value;
      },
      failure,
      finish: () => {},
    },
  );
  await Promise.resolve();
  await Promise.resolve();
  expect(failure).toHaveBeenCalled();
  expect(output).toBe("successful previous");
});

it("fullscreen suspends automatic workers, does not interrupt a manual worker, and only resumes dirty source", async () => {
  vi.useFakeTimers();
  try {
    const queue = new LatestBuildQueue();
    const callbacks = { start: vi.fn(), success: vi.fn(), failure: vi.fn(), finish: vi.fn() };
    queue.submit(async () => "pending", callbacks, 600);
    expect(queue.cancelAutomatic()).toBe(true);
    await vi.advanceTimersByTimeAsync(601);
    expect(callbacks.start).not.toHaveBeenCalled();
    let finish!: (value: string) => void;
    let manualSignal: AbortSignal | undefined;
    queue.submit((signal) => {
      manualSignal = signal;
      return new Promise((resolve) => {
        finish = resolve;
      });
    }, callbacks);
    expect(queue.manualActive).toBe(true);
    expect(queue.cancelAutomatic()).toBe(false);
    expect(manualSignal?.aborted).toBe(false);
    finish("manual");
    await Promise.resolve();
    expect(callbacks.success).toHaveBeenCalledWith("manual");
    const state = {
      enabled: true,
      fullscreen: false,
      ready: true,
      saving: false,
      currentBuild: false,
      hasSource: true,
      manualActive: false,
    };
    expect(shouldAutoBuild({ ...state, fullscreen: true })).toBe(false);
    expect(shouldAutoBuild(state)).toBe(true);
    expect(shouldAutoBuild({ ...state, currentBuild: true })).toBe(false);
    expect(shouldAutoBuild({ ...state, enabled: false })).toBe(false);
  } finally {
    vi.useRealTimers();
  }
});
