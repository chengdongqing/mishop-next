// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { beforeEach, afterEach, expect, it, vi } from "vite-plus/test";
import PaymentMethods from "./payment-methods";
import { createShopT } from "@/i18n/shop/messages";

const mocks = vi.hoisted(() => ({
  start: vi.fn(),
  check: vi.fn(),
  simulate: vi.fn(),
  replace: vi.fn(),
  realtime: vi.fn(),
  locale: "zh-CN",
}));
vi.mock("next-intl", () => ({ useLocale: () => mocks.locale }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ replace: mocks.replace }) }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));
vi.mock("@/hooks/use-realtime-invalidation", () => ({ useRealtimeInvalidation: mocks.realtime }));
vi.mock("@/services/payments", () => ({
  startOrderPayment: mocks.start,
  checkOrderPayment: mocks.check,
  simulateLocalOrderPayment: mocks.simulate,
}));
let shop: HTMLDivElement, host: HTMLDivElement, root: ReturnType<typeof createRoot>;
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: false,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  vi.clearAllMocks();
  mocks.locale = "zh-CN";
  shop = document.body.appendChild(document.createElement("div"));
  shop.className = "storefront";
  host = shop.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => {
  act(() => root.unmount());
  shop.remove();
  vi.unstubAllGlobals();
});
const button = (label: string) =>
  [...shop.querySelectorAll<HTMLButtonElement>("button")].find(
    (b) => b.textContent?.trim() === label,
  )!;
it.each(["wechat_pay", "alipay"] as const)(
  "unconfigured %s remains visible, opens non-payable QR, and refresh retries backend rejection",
  async (provider) => {
    const t = createShopT("zh-CN");
    mocks.start.mockResolvedValue({ ok: false, error: "payment_unavailable" });
    await act(async () => root.render(<PaymentMethods id={12} providers={[]} />));
    expect(button(t("order.payment.wechat_pay"))).toBeDefined();
    expect(button(t("order.payment.alipay"))).toBeDefined();
    await act(async () => button(t(`order.payment.${provider}`)).click());
    expect(mocks.start).toHaveBeenCalledWith({ orderId: 12, provider });
    expect(shop.querySelector('[role="dialog"]')).not.toBeNull();
    expect(shop.querySelector(".ant-modal-title")?.textContent).toBe(
      t(provider === "wechat_pay" ? "shop.wechatPaymentTitle" : "shop.alipayPaymentTitle"),
    );
    expect(button(t("shop.paymentSimulateButton"))).toBeUndefined();
    expect(shop.textContent).toContain(t("shop.paymentNotConfigured"));
    expect(shop.textContent).toContain(t("shop.paymentCodeUnavailable"));
    expect(shop.querySelector('[role="img"][aria-label="' + t("shop.qrCode") + '"]')).toBeNull();
    await act(async () => button(t("shop.refreshPaymentCode")).click());
    expect(mocks.start).toHaveBeenCalledTimes(2);
    expect(mocks.check).not.toHaveBeenCalled();
    expect(mocks.replace).not.toHaveBeenCalled();
  },
);
it("renders only the configured provider's authenticated QR as payable, not a placeholder", async () => {
  const t = createShopT("zh-CN");
  mocks.start.mockResolvedValue({
    ok: true,
    data: {
      presentation: { kind: "qr", value: "synthetic-test-not-real-payment" },
      expiresAt: new Date(Date.now() + 600000).toISOString(),
    },
  });
  await act(async () => root.render(<PaymentMethods id={12} providers={["wechat_pay"]} />));
  await act(async () => button(t("order.payment.wechat_pay")).click());
  expect(shop.querySelector('[role="img"][aria-label="' + t("shop.qrCode") + '"]')).not.toBeNull();
  expect(shop.textContent).not.toContain(t("shop.paymentCodeUnavailable"));
  expect(button(t("order.payment.alipay")).disabled).toBe(true);
  expect(mocks.start).toHaveBeenCalledTimes(1);
});

it("local-only simulated-paid button submits only order ID and provider, then opens labeled success route", async () => {
  const t = createShopT("zh-CN");
  mocks.start.mockResolvedValue({ ok: false, error: "payment_unavailable" });
  mocks.simulate.mockResolvedValue({ ok: true, data: { status: "simulated" } });
  await act(async () => root.render(<PaymentMethods id={12} providers={[]} simulationEnabled />));
  await act(async () => button(t("order.payment.wechat_pay")).click());
  expect(shop.textContent).toContain(t("shop.paymentSimulationHint"));
  await act(async () => button(t("shop.paymentSimulateButton")).click());
  expect(mocks.simulate).toHaveBeenCalledExactlyOnceWith({ orderId: 12, provider: "wechat_pay" });
  expect(mocks.replace).toHaveBeenCalledWith("/orders/pay/success/12");
});

it("a verified late payment requiring review stays visible rather than redirecting as closed or paid", async () => {
  const t = createShopT("zh-CN");
  mocks.start.mockResolvedValue({ ok: false, error: "payment_processing" });
  mocks.check.mockResolvedValue({ ok: true, data: { status: "review" } });
  await act(async () => root.render(<PaymentMethods id={12} providers={["wechat_pay"]} />));
  await act(async () => button(t("order.payment.wechat_pay")).click());
  await act(async () => button(t("shop.refreshPaymentCode")).click());
  expect(mocks.check).toHaveBeenCalledExactlyOnceWith(12);
  expect(shop.textContent).toContain(t("shop.paymentReview"));
  expect(mocks.replace).not.toHaveBeenCalled();
});

it("payment invalidation rechecks the authenticated order and never treats a push as proof", async () => {
  const t = createShopT("zh-CN");
  mocks.start.mockResolvedValue({ ok: false, error: "payment_processing" });
  await act(async () => root.render(<PaymentMethods id={12} providers={["wechat_pay"]} />));
  expect(mocks.realtime.mock.calls.at(-1)?.[2]).toMatchObject({ enabled: false });
  await act(async () => button(t("order.payment.wechat_pay")).click());
  const [topic, invalidate, options] = mocks.realtime.mock.calls.at(-1)!;
  expect(topic).toBe("payment");
  expect(options).toEqual({ enabled: true, fallbackMs: 8000, connectedMs: 30000 });
  mocks.check.mockResolvedValueOnce({ ok: true, data: { status: "pending" } });
  await act(async () => invalidate());
  expect(mocks.check).toHaveBeenCalledExactlyOnceWith(12);
  expect(mocks.replace).not.toHaveBeenCalled();

  mocks.check.mockResolvedValueOnce({ ok: true, data: { status: "paid" } });
  await act(async () => invalidate());
  expect(mocks.check).toHaveBeenCalledTimes(2);
  expect(mocks.replace).toHaveBeenCalledExactlyOnceWith("/orders/pay/success/12");
  expect(mocks.realtime.mock.calls.at(-1)?.[2]).toMatchObject({ enabled: false });
});
