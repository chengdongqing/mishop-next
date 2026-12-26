// @vitest-environment jsdom
import { act, createRef } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import FlashLoop, { type FlashLoopHandle } from "./flash-loop";
vi.mock("motion/react", () => ({ useReducedMotion: () => false }));

it("wraps through matching edge clones with no animated reset and cleans timers", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const ref = createRef<FlashLoopHandle>();
  const cards = ["A", "B", "C", "D", "E"];
  try {
    await act(async () => root.render(<FlashLoop cards={cards} ref={ref} />));
    const track = () => host.querySelector("[data-flash-loop-position]") as HTMLDivElement;
    const pos = () => Number(track().dataset.flashLoopPosition);
    const visible = () =>
      [...track().children]
        .filter((node) => node.getAttribute("aria-hidden") === "false")
        .map((node) => node.textContent)
        .join("");
    expect(pos()).toBe(4);
    expect(visible()).toBe("ABCD");
    for (let i = 0; i < 4; i++) {
      await act(async () => ref.current?.next());
      await act(async () => vi.advanceTimersByTime(600));
    }
    expect(visible()).toBe("EABC");
    await act(async () => ref.current?.next());
    expect(pos()).toBe(9);
    expect(visible()).toBe("ABCD");
    await act(async () => vi.advanceTimersByTime(600));
    expect(pos()).toBe(4);
    expect(visible()).toBe("ABCD");
    expect(track().style.transition).toBe("none");
    await act(async () => ref.current?.prev());
    expect(visible()).toBe("EABC");
    await act(async () => vi.advanceTimersByTime(600));
    expect(pos()).toBe(8);
    expect(visible()).toBe("EABC");
    await act(async () => ref.current?.next());
    await act(async () => root.render(null));
    expect(vi.getTimerCount()).toBe(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
