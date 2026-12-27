// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { createShopT } from "@/i18n/shop/messages";
import { localizeCheckoutIssue } from "@/i18n/shop/errors";
import CheckoutPage from "./page";
import CheckoutIssues from "./checkout-issues";

const mocks = vi.hoisted(() => ({
  checkout: vi.fn(),
  addresses: vi.fn(),
  locale: "en",
  renderCheckout: vi.fn(),
}));
vi.mock("@/services/cart", () => ({ getCheckoutData: mocks.checkout }));
vi.mock("@/services/shipping-address", () => ({ findShippingAddresses: mocks.addresses }));
vi.mock("@/i18n/shop/server", () => ({ getShopT: async () => createShopT(mocks.locale) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => mocks.locale }));
vi.mock("@/components/layout/mini-header", () => ({ default: () => null }));
vi.mock("./checkout", () => ({
  default: (props: unknown) => {
    mocks.renderCheckout(props);
    return <div data-checkout-success />;
  },
}));

let host: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.clearAllMocks();
  mocks.locale = "en";
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  host.remove();
  vi.unstubAllGlobals();
});
it("checkout page shows exact selected row problems and an explicit cart link instead of rendering or redirecting checkout", async () => {
  mocks.checkout.mockResolvedValue({
    ok: false,
    issues: [
      { lineId: 3, skuId: 17, productName: "Mug", skuName: "Blue", reason: "商品库存不足" },
      {
        lineId: 4,
        skuId: 18,
        productName: "T-shirt",
        skuName: "M",
        reason: "个性化设计已更新，请重新设计",
      },
      { lineId: 5, skuId: 19, reason: "商品不存在" },
    ],
  });
  await act(async () => root.render(await CheckoutPage()));
  const rows = [...host.querySelectorAll("[data-checkout-issue]")];
  expect(rows).toHaveLength(3);
  expect(rows[0].textContent).toContain("Mug");
  expect(rows[0].textContent).toContain("Blue");
  expect(rows[0].textContent).toContain("Insufficient stock");
  expect(rows[1].textContent).toContain("T-shirt");
  expect(rows[1].textContent).toContain("The design has changed");
  expect(rows[2].textContent).toContain("Variant ID: 19");
  expect(rows[2].textContent).toContain("Product not found");
  expect(host.querySelector('a[href="/cart"]')?.textContent).toBe("Back to cart");
  expect(mocks.renderCheckout).not.toHaveBeenCalled();
  expect(mocks.addresses).not.toHaveBeenCalled();
});
it("successful checkout retains the original checkout component and addresses", async () => {
  const data = { products: [], summary: { payableAmount: "100" } };
  const addresses = [{ id: 2 }];
  mocks.checkout.mockResolvedValue({ ok: true, data });
  mocks.addresses.mockResolvedValue(addresses);
  await act(async () => root.render(await CheckoutPage()));
  expect(mocks.renderCheckout).toHaveBeenCalledWith({ checkoutData: data, addresses });
  expect(host.querySelector("[data-checkout-success]")).not.toBeNull();
  expect(host.querySelector("[data-checkout-issue]")).toBeNull();
});
it.each(["zh-CN", "zh-TW", "en", "ar"])(
  "localizes all safe checkout reasons: %s",
  async (locale) => {
    const t = createShopT(locale);
    const reasons = [
      "请选择要结算的商品",
      "结算商品已变化，请刷新后重试",
      "结算暂不可用，请稍后重试",
      "个性化配置无效，请删除后重新设计",
      "个性化结算暂未开放，请取消选择该商品",
      "个性化设计已更新，请重新设计",
      "个性化配置已损坏，请删除后重新设计",
      "该商品需要先完成个性化设计",
      "商品规格已变化，请删除后重新选择",
      "商品不存在",
      "商品库存不足",
      "商品加入购物车数量超过限购数",
      "商品数量无效",
      "该规格暂时缺货",
      "商品已下架",
      "新品尚未开售",
      "闪购活动未开始或已结束",
      "闪购价格已变化，请重新确认",
      "闪购活动库存不足",
      "超出闪购限购数量",
    ];
    for (const reason of reasons) {
      const text = localizeCheckoutIssue(t, reason);
      expect(text).not.toBe("");
      if (["en", "ar"].includes(locale)) expect(text).not.toBe(reason);
    }
    expect(localizeCheckoutIssue(t, "SQL password fixture /private/path")).toBe(
      t("shop.checkoutTemporarilyUnavailable"),
    );
    await act(async () =>
      root.render(<CheckoutIssues issues={[{ reason: reasons[0] }]} locale={locale} />),
    );
    expect(host.querySelector("h1")?.textContent).toBe(t("shop.checkoutBlocked"));
    expect(host.querySelector("[data-checkout-issue]")?.textContent).toContain(
      t("shop.checkoutNoSelection"),
    );
    expect(host.querySelector("a")?.textContent).toBe(t("shop.backCart"));
    expect(host.querySelector("section")?.dir).toBe(locale === "ar" ? "rtl" : "ltr");
  },
);
