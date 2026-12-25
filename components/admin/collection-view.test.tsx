// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import AdminCollectionView from "./collection-view";

it("defaults to list and keeps product/customer display preferences independent", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  localStorage.clear();
  const render = async (collection: "products" | "customers") => {
    await act(async () =>
      root.render(
        <AdminCollectionView
          collection={collection}
          search={<label>搜索</label>}
          list={<p>列表数据</p>}
          grid={<p>网格数据</p>}
        />,
      ),
    );
  };
  const mode = () =>
    host.querySelector("[data-admin-collection-view]")?.getAttribute("data-admin-collection-view");
  const click = async (name: string) => {
    const button = host.querySelector<HTMLButtonElement>(`button[aria-label="${name}"]`);
    expect(button).not.toBeNull();
    await act(async () => button!.click());
  };
  try {
    await render("products");
    expect(mode()).toBe("list");
    await click("网格模式");
    expect(mode()).toBe("grid");
    expect(host.textContent).toContain("网格数据");
    expect(host.textContent).not.toContain("列表数据");
    expect(localStorage.getItem("mishop.admin.products.view")).toBe("grid");
    await render("customers");
    expect(mode()).toBe("list");
    await click("网格模式");
    expect(localStorage.getItem("mishop.admin.customers.view")).toBe("grid");
    await click("列表模式");
    expect(localStorage.getItem("mishop.admin.customers.view")).toBe("list");
    await render("products");
    expect(mode()).toBe("grid");
    expect(host.querySelector('[aria-label="网格模式"]')?.getAttribute("aria-pressed")).toBe(
      "true",
    );
  } finally {
    await act(async () => root.unmount());
    host.remove();
    localStorage.clear();
    vi.unstubAllGlobals();
  }
});

vi.mock("next-intl", async (importOriginal) => ({
  ...(await importOriginal<typeof import("next-intl")>()),
  useLocale: () => "zh-CN",
}));
