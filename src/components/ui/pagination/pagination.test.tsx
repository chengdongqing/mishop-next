// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import Pagination, { RoutePagination } from "./index";
import { pageHref } from "@/lib/query";
const router = vi.hoisted(() => ({ push: vi.fn(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));

it("展示真实总数、切换页码与空状态", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const change = vi.fn();
  try {
    await act(async () =>
      root.render(
        <Pagination current={1} pageSize={20} total={62} onChange={change} compact showTotal />,
      ),
    );
    expect(host.textContent).toContain("共 62 条");
    expect(host.querySelector('button[aria-current="page"]')?.textContent).toBe("1");
    const four = [...host.querySelectorAll("button")].find((b) => b.textContent === "4")!;
    await act(async () => four.click());
    expect(change).toHaveBeenLastCalledWith(4, 20);
    expect(host.querySelector("input")).toBeNull();
    expect(change).toHaveBeenCalledTimes(1);
    await act(async () =>
      root.render(<Pagination current={1} total={0} onChange={change} compact showTotal />),
    );
    expect(host.querySelector('button[aria-current="page"]')).toBeNull();
    expect(host.querySelector("button[aria-label=下一页]")?.hasAttribute("disabled")).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("bounds the visible window and resets page one when changing size", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const change = vi.fn();
  try {
    await act(async () =>
      root.render(
        <Pagination
          current={5000}
          pageSize={20}
          total={1_000_000}
          compact
          showSizeChanger
          pageSizeOptions={[20, 40, 80, 0]}
          onChange={change}
        />,
      ),
    );
    expect(host.querySelectorAll("button").length).toBeLessThanOrEqual(7);
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe("5000");
    expect(host.querySelector("[role=combobox]")).not.toBeNull();
    await act(async () =>
      host
        .querySelector(".ant-select-selector")!
        .dispatchEvent(new MouseEvent("mousedown", { bubbles: true })),
    );
    const options = [...document.querySelectorAll<HTMLElement>(".ant-select-item-option")];
    expect(options).toHaveLength(3);
    const option = options.find((item) => item.textContent?.includes("40"))!;
    await act(async () => option.click());
    expect(change).toHaveBeenCalledExactlyOnceWith(1, 40);
    await act(async () =>
      root.render(<Pagination current={9} total={25} pageSize={10} onChange={change} />),
    );
    expect(host.querySelector('[aria-current="page"]')).toBeNull();
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="上一页"]')!.click(),
    );
    expect(change).toHaveBeenLastCalledWith(3, 10);
    await act(async () =>
      root.render(<Pagination current={2} total={NaN} pageSize={0} onChange={change} />),
    );
    expect([...host.querySelectorAll("button")].every((button) => button.disabled)).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("URL pagination preserves filters and scroll/history semantics", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  router.push.mockClear();
  router.replace.mockClear();
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const href = "/admin/products?page=2&q=a%26b&filter=all&tag=x&tag=y#list";
  try {
    await act(async () =>
      root.render(<RoutePagination current={2} total={80} pageSize={20} href={href} compact />),
    );
    const first = [...host.querySelectorAll("button")].find(
      (button) => button.textContent === "1",
    )!;
    await act(async () => first.click());
    expect(router.push).toHaveBeenCalledExactlyOnceWith(
      "/admin/products?q=a%26b&filter=all&tag=x&tag=y#list",
      { scroll: false },
    );
    await act(async () =>
      root.render(
        <RoutePagination
          current={2}
          total={80}
          pageSize={20}
          href="/search?q=a%26b&page=2"
          replace
          scroll
          explicitFirst
        />,
      ),
    );
    await act(async () =>
      host.querySelector<HTMLButtonElement>('button[aria-label="上一页"]')!.click(),
    );
    expect(router.replace).toHaveBeenCalledExactlyOnceWith("/search?q=a%26b&page=1", {
      scroll: true,
    });
    expect(() => pageHref("https://outside.invalid/a", 2)).toThrow("local URL");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
