// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import HeroCarousel from "./hero-carousel";
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("motion/react", () => ({ useReducedMotion: () => false }));
it("renders only arrows and slide dots, pauses on focus, and stops rotation after manual navigation", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <HeroCarousel
          banners={[
            { src: "/a.svg", href: "/a" },
            { src: "/b.svg", href: "/b" },
          ]}
        />,
      ),
    );
    const buttons = Array.from(host.querySelectorAll("button"));
    expect(buttons.map((b) => b.getAttribute("aria-label"))).toEqual([
      "Previous slide",
      "Next slide",
      "Show recommendation 1",
      "Show recommendation 2",
    ]);
    const current = () =>
      host.querySelector('button[aria-pressed="true"]')?.getAttribute("aria-label");
    expect(current()).toBe("Show recommendation 1");
    await act(async () => vi.advanceTimersByTime(6000));
    expect(current()).toBe("Show recommendation 2");
    await act(async () => buttons[0].focus());
    await act(async () => vi.advanceTimersByTime(12000));
    expect(current()).toBe("Show recommendation 2");
    await act(async () => buttons[0].click());
    expect(current()).toBe("Show recommendation 1");
    await act(async () => buttons[0].blur());
    await act(async () => vi.advanceTimersByTime(12000));
    expect(current()).toBe("Show recommendation 1");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
