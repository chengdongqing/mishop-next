// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
import BehaviorPanelView from "./behavior-panel-view";
import { refreshBehaviorReport } from "./behavior-actions";
import type { readBehaviorReport } from "@/modules/admin/behavior-report";

vi.mock("./behavior-actions", () => ({ refreshBehaviorReport: vi.fn() }));
const report: Awaited<ReturnType<typeof readBehaviorReport>> = {
  days: 30,
  summary: {
    views: 0,
    clicks: 0,
    dwell: 0,
    adds: 0,
    visits: 0,
    viewedProduct: 0,
    addedUsers: 0,
    checkout: 0,
  },
  pages: [],
  trend: [],
  clicks: [],
  recent: [],
  recentTotal: 0,
  recentPage: 1,
  recentPageSize: 20,
};

it("自动刷新无按钮闪动，手动刷新只旋转原图标", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const descriptor = Object.getOwnPropertyDescriptor(document, "visibilityState");
  Object.defineProperty(document, "visibilityState", { configurable: true, value: "visible" });
  try {
    let finish!: (value: typeof report) => void;
    vi.mocked(refreshBehaviorReport).mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    await act(async () =>
      root.render(<BehaviorPanelView initialReport={report} initialUpdatedAt="18:00:00" />),
    );
    const button = Array.from(host.querySelectorAll("button")).find((b) =>
      b.textContent?.includes("刷新"),
    )!;
    const icon = button.querySelector("svg")!;
    await act(async () => vi.advanceTimersByTime(10000));
    expect(button.querySelectorAll("svg")).toHaveLength(1);
    expect(icon.getAttribute("class")).not.toContain("animate-spin");
    await act(async () => finish(report));
    await act(async () => button.click());
    expect(button.querySelector("svg")).toBe(icon);
    expect(icon.getAttribute("class")).toContain("animate-spin");
    expect(button.disabled).toBe(false);
    await act(async () => finish(report));
    expect(icon.getAttribute("class")).toContain("animate-spin");
    await act(async () => vi.advanceTimersByTime(600));
    expect(button.querySelector("svg")).toBe(icon);
    expect(icon.getAttribute("class")).not.toContain("animate-spin");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    if (descriptor) Object.defineProperty(document, "visibilityState", descriptor);
    else Reflect.deleteProperty(document, "visibilityState");
    vi.useRealTimers();
    vi.unstubAllGlobals();
  }
});

it("客户详情不重复提供手动刷新，整体刷新后的服务器数据立即渲染", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <BehaviorPanelView customer={56} initialReport={report} initialUpdatedAt="18:00:00" />,
      ),
    );
    expect(
      Array.from(host.querySelectorAll("button")).some((b) => b.textContent?.includes("刷新")),
    ).toBe(false);
    const next = { ...report, summary: { ...report.summary, views: 7 } };
    await act(async () =>
      root.render(
        <BehaviorPanelView customer={56} initialReport={next} initialUpdatedAt="18:00:10" />,
      ),
    );
    expect(host.textContent).toContain("更新于 18:00:10");
    expect(host.textContent).toContain("浏览次数7");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
