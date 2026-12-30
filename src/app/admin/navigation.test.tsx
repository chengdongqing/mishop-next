// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { isNavigationActive } from "@/components/admin/workspace";
import AdminNavigation from "./navigation";

const route = vi.hoisted(() => ({ pathname: "/admin" }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("next/navigation", () => ({ usePathname: () => route.pathname }));
const permissions = {
  system: true,
  overview: true,
  catalog: true,
  catalogEdit: true,
  orders: true,
  fulfillment: true,
  reviews: true,
  customers: true,
  content: true,
  videos: true,
  launch: true,
  flash: true,
  appearance: true,
  diagnostics: true,
  legal: true,
};
it("keeps the host menu order, group disclosure, active descendants and permissions", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubEnv("NODE_ENV", "development");
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const button = (text: string) =>
    Array.from(host.querySelectorAll("button")).find((b) => b.textContent === text)!;
  const section = (b: HTMLButtonElement) =>
    document.getElementById(b.getAttribute("aria-controls")!)!;
  try {
    await act(async () => root.render(<AdminNavigation permissions={permissions} />));
    expect(
      Array.from(host.querySelector("nav")!.children).map(
        (e) => e.querySelector("button")?.textContent ?? e.textContent,
      ),
    ).toEqual(["运营总览", "商品列表", "订单管理", "客户管理", "商品定制", "运营配置", "系统管理"]);
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe("运营总览");
    const orders = button("订单管理");
    expect(orders.getAttribute("aria-expanded")).toBe("false");
    expect(section(orders).hidden).toBe(true);
    await act(async () => orders.click());
    expect(orders.getAttribute("aria-expanded")).toBe("true");
    expect(section(orders).hidden).toBe(false);
    route.pathname = "/admin/orders/123";
    await act(async () => root.render(<AdminNavigation permissions={permissions} />));
    expect(button("订单管理").getAttribute("aria-expanded")).toBe("true");
    expect(button("订单管理").getAttribute("data-current")).toBe("true");
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe("订单列表");
    expect(button("系统管理").getAttribute("aria-expanded")).toBe("false");
    route.pathname = "/admin/customization/artworks/42";
    await act(async () => root.render(<AdminNavigation permissions={permissions} />));
    expect(button("商品定制").getAttribute("aria-expanded")).toBe("true");
    expect(
      Array.from(section(button("商品定制")).querySelectorAll("a"))
        .slice(0, 2)
        .map((a) => a.textContent),
    ).toEqual(["设计库", "定制商品"]);
    expect(
      [...section(button("商品定制")).querySelectorAll("button")]
        .find((el) => el.textContent === "资源管理")!
        .getAttribute("aria-expanded"),
    ).toBe("false");
    await act(async () =>
      [...section(button("商品定制")).querySelectorAll("button")]
        .find((el) => el.textContent === "资源管理")!
        .click(),
    );
    expect(
      section(
        [...section(button("商品定制")).querySelectorAll("button")].find(
          (el) => el.textContent === "资源管理",
        )!,
      ).hidden,
    ).toBe(false);
    route.pathname = "/admin/customization/clipart-categories/1";
    await act(async () => root.render(<AdminNavigation permissions={permissions} />));
    expect(button("商品定制").getAttribute("aria-expanded")).toBe("true");
    expect(
      [...section(button("商品定制")).querySelectorAll("button")]
        .find((el) => el.textContent === "资源管理")!
        .getAttribute("aria-expanded"),
    ).toBe("true");
    expect(
      [...section(button("商品定制")).querySelectorAll("button")]
        .find((el) => el.textContent === "资源管理")!
        .getAttribute("data-current"),
    ).toBe("true");
    route.pathname = "/admin/products/42";
    await act(async () => root.render(<AdminNavigation permissions={permissions} />));
    expect(button("商品管理")).toBeUndefined();
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe("商品列表");
    route.pathname = "/admin/products/dynamic-details";
    await act(async () => root.render(<AdminNavigation permissions={permissions} />));
    expect(
      host.querySelector('a[href="/admin/products"]')?.getAttribute("aria-current"),
    ).toBeNull();
    expect(button("运营配置").getAttribute("data-current")).toBe("true");
    expect(button("运营配置").getAttribute("aria-expanded")).toBe("true");
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe("商品介绍");
    expect(
      section(button("运营配置")).querySelector('a[href="/admin/products/dynamic-details"]'),
    ).not.toBeNull();

    route.pathname = "/admin/products/dynamic-details/42";
    await act(async () => root.render(<AdminNavigation permissions={permissions} />));
    expect(button("运营配置").getAttribute("data-current")).toBe("true");
    expect(host.querySelector('[aria-current="page"]')?.textContent).toBe("商品介绍");
    route.pathname = "/admin/products";
    await act(async () =>
      root.render(
        <AdminNavigation
          permissions={{
            ...permissions,
            orders: false,
            fulfillment: false,
            system: false,
            appearance: false,
            diagnostics: false,
            catalog: false,
            catalogEdit: false,
          }}
        />,
      ),
    );
    expect(button("订单管理")).toBeUndefined();
    expect(button("系统管理")).toBeUndefined();
    expect(button("商品定制")).toBeUndefined();
    expect(button("资源管理")).toBeUndefined();
    expect(host.querySelector('[aria-current="page"]')).toBeNull();
    expect(
      isNavigationActive("/admin/products/1", { href: "/admin", label: "root", exact: true }),
    ).toBe(false);
    expect(
      isNavigationActive("/admin/orders-extra", { href: "/admin/orders", label: "orders" }),
    ).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
