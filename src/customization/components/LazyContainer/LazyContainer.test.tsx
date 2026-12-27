// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { LazyContainer } from "./LazyContainer";

it("mounts on first open, preserves the child when reopened, and destroys it after closing", () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.createElement("div");
  const root = createRoot(host);
  const render = (open: boolean) =>
    act(() =>
      root.render(
        <LazyContainer open={open} destroyOnHidden>
          <input />
        </LazyContainer>,
      ),
    );
  const input = () => host.querySelector("input");
  try {
    render(false);
    expect(input()).toBeNull();
    render(true);
    const mounted = input();
    expect(mounted).not.toBeNull();
    render(false);
    act(() => {
      vi.advanceTimersByTime(500);
    });
    render(true);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(input()).toBe(mounted);
    render(false);
    act(() => {
      vi.advanceTimersByTime(1000);
    });
    expect(input()).toBeNull();
  } finally {
    act(() => root.unmount());
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
