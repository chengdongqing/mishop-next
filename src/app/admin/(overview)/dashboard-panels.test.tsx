// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { OrderStatus } from "@/enums/order";
const fixture = vi.hoisted(() => ({
  queue: vi.fn(),
  refresh: undefined as undefined | (() => void | Promise<void>),
}));
vi.mock("./overview-actions", () => ({
  loadOrderQueue: fixture.queue,
  loadOrderPeriod: vi.fn(),
  loadProducts: vi.fn(),
  loadUsers: vi.fn(),
}));
vi.mock("@/hooks/use-realtime-invalidation", () => ({
  useRealtimeInvalidation: (_topic: string, refresh: () => void | Promise<void>) => {
    fixture.refresh = refresh;
  },
}));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/components/ui/segmented-control", () => ({ RouteSegmentedControl: () => null }));
import { LiveOrderQueue } from "./dashboard-panels";
it("周期切换保留独立队列节点、数字和请求，收到推送时单独更新", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  fixture.queue.mockResolvedValueOnce([{ status: OrderStatus.PENDING_PAYMENT, count: 5 }]);
  const render = (period: string) => (
    <>
      <LiveOrderQueue canOpen={false} />
      <div key={period}>{period}</div>
    </>
  );
  try {
    await act(async () => root.render(render("day")));
    const queue = host.querySelector("[data-overview-order-queue]");
    expect(queue?.textContent).toContain("5");
    expect(fixture.queue).toHaveBeenCalledTimes(1);
    await act(async () => root.render(render("month")));
    expect(host.querySelector("[data-overview-order-queue]")).toBe(queue);
    expect(queue?.textContent).toContain("5");
    expect(fixture.queue).toHaveBeenCalledTimes(1);
    fixture.queue.mockResolvedValueOnce([{ status: OrderStatus.PENDING_PAYMENT, count: 6 }]);
    await act(async () => fixture.refresh?.());
    expect(queue?.textContent).toContain("6");
    expect(fixture.queue).toHaveBeenCalledTimes(2);
    fixture.queue.mockRejectedValueOnce(new Error("temporarily unavailable"));
    await act(async () => fixture.refresh?.());
    expect(queue?.textContent).toContain("6");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
