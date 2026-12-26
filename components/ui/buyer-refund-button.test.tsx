// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { OrderStatus } from "@/enums/order";
import { BuyerRefundButton } from "./buyer-refund-button";
import { createShopT } from "@/i18n/shop/messages";
const mocks = vi.hoisted(() => ({
  locale: "zh-CN",
  submit: vi.fn(),
  refresh: vi.fn(),
  success: vi.fn(),
}));
vi.mock("next-intl", () => ({ useLocale: () => mocks.locale }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: mocks.refresh }) }));
vi.mock("@/modules/after-sales/actions", () => ({ submitAfterSale: mocks.submit }));
vi.mock("@/components/ui/toast", () => ({ default: { success: mocks.success } }));

it("renders refund quick entry only for the four paid eligible stages, never an active request", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
      mocks.locale = locale;
      const t = createShopT(locale);
      await act(async () =>
        root.render(
          <>
            {Object.values(OrderStatus).map((status, index) => (
              <BuyerRefundButton key={status} orderId={index + 1} status={status} paid />
            ))}
            <BuyerRefundButton orderId={20} status={OrderStatus.COMPLETED} paid={false} />
            <BuyerRefundButton orderId={21} status={OrderStatus.COMPLETED} paid hasActive />
          </>,
        ),
      );
      const buttons = host.querySelectorAll("button");
      expect(buttons).toHaveLength(4);
      expect([...buttons].map((button) => button.textContent)).toEqual([
        t("shop.requestRefund"),
        t("shop.requestRefund"),
        t("shop.requestRefund"),
        t("shop.requestAfterSales"),
      ]);
    }
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
it("opens controlled localized refund request, requires reason, warns of return and review, submits only existing request action", async () => {
  vi.clearAllMocks();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  mocks.locale = "en";
  document.documentElement.lang = "en";
  const host = document.body.appendChild(document.createElement("div"));
  host.className = "storefront";
  const root = createRoot(host);
  const modal = () => host.querySelector<HTMLElement>('[role="dialog"]')!;
  const t = createShopT("en");
  const confirm = () =>
    modal().querySelector<HTMLButtonElement>(
      `button[aria-label="${t("shop.refundRequestSubmit")}"]`,
    )!;
  try {
    await act(async () =>
      root.render(<BuyerRefundButton orderId={7} status={OrderStatus.COMPLETED} paid />),
    );
    await act(async () => host.querySelector("button")!.click());
    expect(modal().querySelector(".ant-modal-title")?.textContent).toBe(
      t("shop.requestAfterSales"),
    );
    expect(modal().textContent).toContain(t("shop.refundRequestShipped"));
    expect(modal().textContent).toContain(t("shop.refundRequestReview"));
    expect(confirm().disabled).toBe(true);
    expect(mocks.submit).not.toHaveBeenCalled();
    const textarea = modal().querySelector("textarea")!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")!.set!.call(
        textarea,
        "Example reason",
      );
      textarea.dispatchEvent(new Event("input", { bubbles: true }));
    });
    expect(confirm().disabled).toBe(false);
    mocks.submit.mockResolvedValueOnce({ ok: false, error: "该订单已有进行中的售后申请" });
    await act(async () => confirm().click());
    expect(modal().querySelector('[role="alert"]')?.textContent).toBe(
      t("shop.refundRequestDuplicate"),
    );
    expect(mocks.submit).toHaveBeenCalledWith({
      orderId: 7,
      reason: "Example reason",
      expectedKind: "return_refund",
    });
    expect(mocks.refresh).not.toHaveBeenCalled();
    mocks.submit.mockResolvedValueOnce({ ok: true, data: 101 });
    await act(async () => confirm().click());
    expect(mocks.refresh).toHaveBeenCalledTimes(1);
    expect(mocks.success).toHaveBeenCalledWith(t("shop.refundRequestSubmitted"));
  } finally {
    await act(async () => root.unmount());
    host.remove();
    document.documentElement.lang = "zh-CN";
    vi.unstubAllGlobals();
  }
});
