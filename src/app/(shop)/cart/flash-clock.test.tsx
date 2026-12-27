// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { vi, it, expect } from "vite-plus/test";
import { CartFlashClock, CartFlashCountdown, remainingSeconds, countdownText } from "./flash-clock";
import type { CartProduct } from "@/types/product";
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
const base: CartProduct = {
  id: 1,
  skuId: 1,
  productId: 1,
  productName: "a",
  fullName: "a",
  skuName: "a",
  pictureUrl: "/x",
  quantity: 1,
  price: "10",
  checked: true,
  flashItemId: 7,
  flashUnitPrice: "10",
  ordinaryPrice: "20",
};
it("uses server clock offset and supports long actual activity durations", () => {
  expect(remainingSeconds({ endsAt: 7000, serverNow: 3000, receivedAt: 100000 }, 102000)).toBe(2);
  expect(remainingSeconds({ endsAt: 7000, serverNow: 3000, receivedAt: 100000 }, 200000)).toBe(0);
  expect(countdownText(90061)).toBe("25:01:01");
});
it("one clock for multiple deadlines, refreshes only each elapsed window and cleans timer", async () => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.spyOn(document, "visibilityState", "get").mockReturnValue("visible");
  vi.setSystemTime(new Date(100000));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const refresh = vi.fn(async () => {});
  const products = [
    { ...base, flashTiming: { endsAt: 3000, serverNow: 1000, receivedAt: 100000 } },
    {
      ...base,
      id: 2,
      skuId: 2,
      flashItemId: 8,
      flashTiming: { endsAt: 5000, serverNow: 1000, receivedAt: 100000 },
    },
  ];
  try {
    await act(async () =>
      root.render(
        <CartFlashClock products={products} refresh={refresh}>
          {products.map((p) => (
            <CartFlashCountdown key={p.id} product={p} />
          ))}
        </CartFlashClock>,
      ),
    );
    expect(vi.getTimerCount()).toBe(1);
    expect([...host.querySelectorAll("[role=timer]")].map((e) => e.textContent)).toEqual([
      "00:00:02",
      "00:00:04",
    ]);
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(host.querySelector("[role=timer]")?.textContent).toBe("00:00:02");
    await act(async () => vi.advanceTimersByTimeAsync(2000));
    expect(refresh).toHaveBeenCalledTimes(2);
    expect(host.querySelectorAll("[role=timer]")).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    expect(vi.getTimerCount()).toBe(0);
    host.remove();
    vi.restoreAllMocks();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});
