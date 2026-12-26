// @vitest-environment jsdom
import { act, type ReactNode } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ProductLaunchSection, { useLaunchClock } from "./product-launch-section";
import { listProductLaunches } from "@/services/product-launch";
vi.mock("@/services/product-launch", () => ({ listProductLaunches: vi.fn() }));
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
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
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
