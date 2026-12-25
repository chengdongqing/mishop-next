// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import FulfillmentButton from "./fulfillment-button";
import AdminAfterSaleButton from "./[id]/after-sale-button";
import { OrderStatus } from "@/enums/order";
import { completeFulfillment, closeUnpaidOrder } from "./actions";
import { submitAdminAfterSale, operateAfterSale } from "@/modules/after-sales/actions";
import AfterSaleControl from "@/components/admin/after-sale-controls";

vi.mock("./actions", () => ({
  completeFulfillment: vi.fn(),
  closeUnpaidOrder: vi.fn(),
}));
vi.mock("@/modules/after-sales/actions", () => ({
  submitAdminAfterSale: vi.fn(),
  operateAfterSale: vi.fn(),
  submitAfterSale: vi.fn(),
}));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("next-intl", () => ({ useLocale: () => "zh-CN" }));
vi.mock("@/modules/admin/appearance/store", () => ({ useResolvedAdminAppearance: () => "dark" }));

it("shipment and after-sales use AntD modal and footer; cancel submits no business action", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.stubGlobal("matchMedia", () => ({
    matches: true,
    addListener() {},
    removeListener() {},
    addEventListener() {},
    removeEventListener() {},
  }));
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  const modal = () => document.querySelector('[role="dialog"]')!;
  const normal = (text: string) =>
    [...modal().querySelectorAll<HTMLButtonElement>(".ant-btn")].find(
      (button) => button.textContent?.replace(/\s/g, "") === text,
    )!;
  try {
    await act(async () =>
      root.render(
        <FulfillmentButton id={10} number="SYNTHETIC" status={OrderStatus.PENDING_SHIPPING} />,
      ),
    );
    await act(async () => host.querySelector("button")!.click());
    expect(modal().querySelector(".ant-modal-content")).not.toBeNull();
    expect(modal().textContent).toContain("确认发货");
    expect(normal("确认发货").classList.contains("ant-btn-primary")).toBe(true);
    expect(normal("取消").classList.contains("ant-btn-default")).toBe(true);
    await act(async () => normal("确认发货").click());
    expect(modal().querySelector('[role="alert"]')).not.toBeNull();
    expect(completeFulfillment).not.toHaveBeenCalled();
    await act(async () => normal("取消").click());
    expect(completeFulfillment).not.toHaveBeenCalled();
    expect(closeUnpaidOrder).not.toHaveBeenCalled();
    await act(async () => root.render(<AdminAfterSaleButton orderId={10} kind="refund" />));
    await act(async () => host.querySelector("button")!.click());
    expect(modal().querySelector("textarea")).not.toBeNull();
    expect(normal("确认发起申请").disabled).toBe(true);
    expect(normal("确认发起申请").classList.contains("ant-btn-primary")).toBe(true);
    await act(async () => normal("取消").click());
    expect(submitAdminAfterSale).not.toHaveBeenCalled();
    await act(async () => root.render(<AfterSaleControl admin action="receive-return" id={42} />));
    await act(async () => host.querySelector("button")!.click());
    expect(modal().textContent).toContain("确认收到退货");
    expect(normal("确认").disabled).toBe(true);
    expect(normal("确认").classList.contains("ant-btn-primary")).toBe(true);
    await act(async () => normal("取消").click());
    expect(operateAfterSale).not.toHaveBeenCalled();
    await act(async () => root.render(<AfterSaleControl action="withdraw" id={42} />));
    await act(async () => host.querySelector("button")!.click());
    // Buyer still has the original inline confirmation, not an admin dialog.
    expect(host.textContent).toContain("撤回申请");
    expect(host.querySelector('[role="dialog"]')).toBeNull();
    expect(operateAfterSale).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
