// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { summarizeLogs, normalizeLogFilter, type LogEvent } from "@/modules/diagnostics/contract";
const { refresh } = vi.hoisted(() => ({ refresh: vi.fn() }));
vi.mock("./actions", () => ({ refreshDiagnostics: refresh }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "light" }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }),
  usePathname: () => "/admin/logs",
  useSelectedLayoutSegment: () => null,
  useSearchParams: () => new URLSearchParams(),
}));
import DiagnosticsPanel from "./panel";
const now = Date.UTC(2026, 0, 1, 12);
const events: LogEvent[] = Array.from({ length: 31 }, (_, i) => ({
  id: `12345678-abcd-4321-abcd-${String(i).padStart(12, "0")}`,
  at: now - i * 1000,
  kind: i === 0 ? "runtime" : "visit",
  level: i === 0 ? "error" : "info",
  method: "GET",
  route: "/products/…",
  ...(i === 0
    ? {
        error: "TypeError",
        fingerprint: "0123456789abcdef",
        stage: "render",
        source: "next",
        detail: {
          error: "TypeError",
          message: "undefined-property",
          frames: ["src/app/admin/logs/panel.tsx:10:2"],
          truncated: true,
          cause: {
            error: "Error",
            message: "network",
            frames: ["node:internal/process:10:2"],
            truncated: false,
          },
        },
      }
    : { status: 200, durationMs: 42 }),
}));
function fixture(available = true, page = 1) {
  return { ...summarizeLogs(available ? events : [], { page }, now), available };
}
it("actual panel renders metrics, charts, safe detail, page selection and failed refresh", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <DiagnosticsPanel
          initial={fixture()}
          audits={[{ id: "7", at: now, kind: "publication" }]}
        />,
      ),
    );
    expect(host.textContent).toContain("已记录 HTTP 请求");
    expect(host.textContent).toContain("访问请求趋势");
    expect(host.textContent).toContain("异常事件趋势");
    expect(host.textContent).toContain("商品发布");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(30);
    expect(host.querySelector('[aria-label="级别"]')).not.toBeNull();
    const details = host.querySelector<HTMLButtonElement>('button[aria-label="事件详情"]')!;
    expect(details.classList.contains("admin-row-action")).toBe(true);
    expect(details.closest("td")?.hasAttribute("data-admin-sticky-action")).toBe(true);
    expect(host.querySelector("th[data-admin-sticky-action]")).not.toBeNull();
    await act(async () => details.click());
    expect(document.body.textContent).toContain("TypeError");
    expect(document.body.textContent).toContain("0123456789abcdef");
    expect(document.body.textContent).toContain("尝试读取 undefined 的属性");
    expect(document.body.textContent).toContain("src/app/admin/logs/panel.tsx:10:2");
    expect(document.body.textContent).toContain("原因链");
    const close = document.querySelector<HTMLButtonElement>(".ant-modal-close")!;
    await act(async () => close.click());
    refresh.mockResolvedValueOnce(fixture(true, 2));
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="下一页"]')!.click(),
    );
    expect(refresh).toHaveBeenLastCalledWith({ ...normalizeLogFilter(), page: 2 });
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
    refresh.mockResolvedValueOnce(fixture(false));
    const refreshButton = [...host.querySelectorAll("button")].find(
      (b) => b.textContent?.replace(/\s/g, "") === "刷新",
    )!;
    await act(async () => refreshButton.click());
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("日志存储暂不可用");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(1);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("initial unavailable state does not display false zero charts", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.stubGlobal(
    "ResizeObserver",
    class {
      observe() {}
      unobserve() {}
      disconnect() {}
    },
  );
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    await act(async () => root.render(<DiagnosticsPanel initial={fixture(false)} audits={null} />));
    expect(host.textContent).toContain("日志存储暂不可用");
    expect(host.textContent).not.toContain("访问请求趋势");
    expect(host.textContent).not.toContain("异常事件趋势");
    expect(host.querySelectorAll("tbody tr")).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
