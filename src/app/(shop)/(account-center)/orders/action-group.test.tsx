import { renderToStaticMarkup } from "react-dom/server";
import { expect, it, vi } from "vite-plus/test";
import { OrderStatus } from "@/enums/order";
import type { Order } from "@/types/order";
import ActionGroup from "./action-group";

vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
vi.mock("@/services/orders", () => ({
  cancelOrder: vi.fn(),
  hideBuyerOrder: vi.fn(),
  receiveOrder: vi.fn(),
}));
vi.mock("@/modules/after-sales/actions", () => ({ submitAfterSale: vi.fn() }));
vi.mock("@/components/ui/shop-dialog", () => ({
  default: { confirm: vi.fn() },
  ShopDialog: () => null,
}));
vi.mock("@/components/ui/toast", () => ({ default: {} }));

function markup(status: OrderStatus, paid: boolean, active = false, list = true) {
  const order = {
    id: 42,
    status,
    paymentTime: paid ? new Date(0) : null,
    isReviewed: false,
    afterSaleActive: active,
  } as Order;
  return renderToStaticMarkup(
    <ActionGroup order={order} direction={list ? "vertical" : undefined} />,
  );
}

it("only exposes deletion to completed or canceled list orders without active after-sales", () => {
  for (const status of Object.values(OrderStatus)) {
    const html = markup(status, status !== OrderStatus.PENDING_PAYMENT);
    expect(html.includes("Delete order"), status).toBe(
      [OrderStatus.COMPLETED, OrderStatus.CANCELED].includes(status),
    );
  }
  expect(markup(OrderStatus.COMPLETED, true, true)).not.toContain("Delete order");
  expect(markup(OrderStatus.COMPLETED, true, false, false)).not.toContain("Delete order");
});

it("exposes refund before receipt and after-sales upon completion in both list and detail", () => {
  for (const status of [
    OrderStatus.PENDING_PACKING,
    OrderStatus.PENDING_SHIPPING,
    OrderStatus.PENDING_DELIVERY,
    OrderStatus.COMPLETED,
  ]) {
    const label =
      status === OrderStatus.COMPLETED ? "Request after-sales service" : "Request refund";
    const other =
      status === OrderStatus.COMPLETED ? "Request refund" : "Request after-sales service";
    for (const list of [true, false]) {
      expect(markup(status, true, false, list)).toContain(label);
      expect(markup(status, true, false, list)).not.toContain(other);
      expect(markup(status, true, true, list)).not.toContain(label);
      expect(markup(status, false, false, list)).not.toContain(label);
    }
  }
  for (const status of [OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELED, OrderStatus.REFUNDED]) {
    expect(markup(status, true)).not.toContain("Request refund");
    expect(markup(status, true)).not.toContain("Request after-sales service");
  }
});

it("keeps the payment action on the canonical payment document", () => {
  for (const list of [true, false]) {
    const html = markup(OrderStatus.PENDING_PAYMENT, false, false, list);
    expect(html).toContain('href="/orders/pay?id=42"');
  }
});
