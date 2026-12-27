// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ProductLaunchSection, { LaunchCountdown, useLaunchClock } from "./product-launch-section";
import { listProductLaunches } from "@/app/(shop)/promotion-actions";
vi.mock("@/app/(shop)/promotion-actions", () => ({ listProductLaunches: vi.fn() }));
vi.mock("@/contexts/public-route-locale", () => ({
  PublicLink: ({
    href,
    children,
    ...props
  }: {
    href: string;
    children: ReactNode;
    "aria-label": string;
  }) => (
    <a href={href} aria-label={props["aria-label"]}>
      {children}
    </a>
  ),
}));
const locale = vi.hoisted(() => ({ current: "en" }));
vi.mock("next-intl", () => ({ useLocale: () => locale.current }));
it("launch countdown uses one timer, expires once and cleans up on unmount", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const expiry = vi.fn(),
    receivedAt = Date.now();
  function Probe() {
    const now = useLaunchClock(1000, receivedAt, 3500, true, expiry);
    return <output>{now}</output>;
  }
  try {
    await act(async () => root.render(<Probe />));
    expect(host.textContent).toBe("1000");
    expect(vi.getTimerCount()).toBe(1);
    await act(async () => vi.advanceTimersByTimeAsync(2500));
    expect(host.textContent).toBe("3500");
    expect(expiry).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
    await act(async () => vi.advanceTimersByTimeAsync(5000));
    expect(expiry).toHaveBeenCalledTimes(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("launch card has one accessible product link, not a duplicate view CTA", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  vi.mocked(listProductLaunches).mockResolvedValue([
    {
      id: 1,
      slug: "launch-fixture",
      name: "Fixture product",
      pictureUrl: "/test.png",
      startsAt: Date.now() + 60000,
      serverNow: Date.now(),
      status: "scheduled",
    },
  ]);
  try {
    await act(async () => root.render(<ProductLaunchSection />));
    await act(async () => {
      await new Promise((r) => setTimeout(r, 20));
    });
    const link = host.querySelector("a");
    expect(link?.getAttribute("href")).toBe("/products/launch-fixture/buy");
    expect(link?.getAttribute("aria-label")).toBe("Fixture product");
    expect(host.querySelectorAll("a")).toHaveLength(1);
    expect(host.textContent).not.toContain("View product");
    expect(host.textContent).not.toContain("查看新品");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it.each(["zh-CN", "zh-TW", "en", "ar"])(
  "localizes the launch countdown day unit in %s",
  async (language) => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    vi.useFakeTimers();
    locale.current = language;
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    try {
      const serverNow = Date.now();
      await act(async () =>
        root.render(
          <LaunchCountdown
            startsAt={serverNow + 6 * 86400000}
            serverNow={serverNow}
            receivedAt={serverNow}
          />,
        ),
      );
      const day = new Intl.NumberFormat(language, {
        style: "unit",
        unit: "day",
        unitDisplay: "narrow",
      }).format(6);
      expect(host.textContent).toBe(`${day} 00:00:00`);
      if (language === "zh-CN") expect(host.textContent).toBe("6天 00:00:00");
      if (language === "en") expect(host.textContent).toBe("6d 00:00:00");
    } finally {
      await act(async () => root.unmount());
      host.remove();
      locale.current = "en";
      vi.useRealTimers();
      vi.unstubAllGlobals();
    }
  },
);
