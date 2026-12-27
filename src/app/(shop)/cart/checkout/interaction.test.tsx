// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { it, expect, vi } from "vite-plus/test";
import Checkout from "./checkout";
import openForm from "@/app/(shop)/(account-center)/user/addresses/form";
import type { CartCheckout } from "@/types/cart";
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/services/shipping-address", () => ({}));
vi.mock("@/app/(shop)/(account-center)/user/addresses/form", () => ({ default: vi.fn() }));
vi.mock("./products", () => ({ default: () => null }));
vi.mock("./summary", () => ({ default: () => null }));
vi.mock("./checkout-bar", () => ({
  default: ({ address }: { address?: { address: string } }) => <output>{address?.address}</output>,
}));
it("结算展开新增、选中第五项、收起编辑后同步摘要，删除后清除选择", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const root = createRoot(document.body.appendChild(document.createElement("div")));
  const rows = Array.from({ length: 5 }, (_, i) => ({
    id: i + 1,
    userId: 7,
    recipientName: "收件人" + i,
    recipientPhone: "13900000000",
    city: [],
    address: "地址" + i,
  }));
  const render = async (addresses: typeof rows) => {
    await act(async () =>
      root.render(
        <Checkout
          addresses={addresses}
          checkoutData={{ products: [] } as unknown as CartCheckout}
        />,
      ),
    );
  };
  const click = async (selector: string) => {
    await act(async () => document.querySelector<HTMLButtonElement>(selector)!.click());
  };
  try {
    await render(rows.slice(0, 4));
    await click("[aria-expanded]");
    await click("li:last-child button");
    expect(openForm).toHaveBeenCalledWith(undefined, expect.any(Function));
    await render(rows);
    await click("li:nth-child(5) [aria-pressed]");
    await click("[aria-expanded]");
    await click('li:nth-child(4) button[aria-label^="修改"]');
    expect(openForm).toHaveBeenLastCalledWith(rows[4], expect.any(Function));
    await render(rows.map((r) => (r.id === 5 ? { ...r, address: "新地址" } : r)));
    expect(document.querySelector("output")?.textContent).toBe("新地址");
    await render(rows.slice(0, 4));
    expect(document.querySelector("output")?.textContent).toBe("");
  } finally {
    await act(async () => root.unmount());
    document.body.replaceChildren();
    vi.unstubAllGlobals();
  }
});
