// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import FlashCountdown from "./flash-countdown";

it("ticks against the deadline and releases its timer at zero or unmount", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<FlashCountdown durationSeconds={2} />));
    expect(host.querySelector('[role="timer"]')?.getAttribute("aria-label")).toBe("00:00:02");
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => vi.advanceTimersByTime(1000));
    expect(host.querySelector('[role="timer"]')?.getAttribute("aria-label")).toBe("00:00:01");
    await act(async () => vi.advanceTimersByTime(3000));
    expect(host.querySelector('[role="timer"]')?.getAttribute("aria-label")).toBe("00:00:00");
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => root.render(<FlashCountdown durationSeconds={120} />));
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => root.render(null));
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("uses day plus hours segmentation only in product appearance, same single timer", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(<FlashCountdown durationSeconds={90061} appearance="product" dayLabel="天" />),
    );
    expect(host.querySelector("[role=timer]")?.getAttribute("aria-label")).toBe("1 天 01:01:01");
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => root.render(<FlashCountdown durationSeconds={90061} />));
    expect(host.querySelector("[role=timer]")?.getAttribute("aria-label")).toBe("25:01:01");
    expect(vi.getTimerCount()).toBe(1);
  } finally {
    await act(async () => root.unmount());
    expect(vi.getTimerCount()).toBe(0);
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
