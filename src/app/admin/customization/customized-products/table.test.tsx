// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import ProductBindingTable from "./table";
vi.mock("@/services/customization-bindings", () => ({
  publishProductCustomization: vi.fn(),
  deleteProductCustomization: vi.fn(),
}));
const router = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({ useRouter: () => router }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
it("editable list has Add entry and selection opens same existing product; viewer has no add entry", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  const items = [
    {
      id: 154,
      name: "定制示例",
      productName: "商品示例",
      enabled: true,
      revision: 0,
      designCount: 0,
      previewState: "draft" as const,
    },
  ];
  const props = { items, total: 1, pageSize: 25, page: 1, query: "" };
  const button = () =>
    [...host.querySelectorAll("a")].find((b) => b.textContent?.trim() === "新增");
  try {
    await act(async () => root.render(<ProductBindingTable {...props} editable />));
    expect(button()).toBeDefined();
    expect(host.textContent).toContain("定制示例");
    expect(host.textContent).toContain("商品示例");
    expect(host.querySelectorAll('[data-shop-segmented] input[type="radio"]')).toHaveLength(4);
    expect([...host.querySelectorAll("th")].map((th) => th.textContent)).toContain("更新时间");
    expect(
      host.querySelector('[data-shop-segmented] input[value="all"]')?.hasAttribute("checked"),
    ).toBe(true);
    expect(host.querySelector("[role=switch]")?.hasAttribute("disabled")).toBe(true);
    expect(button()?.getAttribute("href")).toBe("/admin/customization/customized-products/new");
    await act(async () => root.render(<ProductBindingTable {...props} editable={false} />));
    expect(button()).toBeUndefined();
    await act(async () =>
      root.render(<ProductBindingTable {...props} editable mode="available" />),
    );
    const link = [...host.querySelectorAll("a")].find((a) => a.textContent === "选择此商品");
    expect(link?.getAttribute("href")).toBe("/admin/customization/customized-products/154");
    expect([...host.querySelectorAll("th")].map((th) => th.textContent)).not.toContain("关联设计");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
