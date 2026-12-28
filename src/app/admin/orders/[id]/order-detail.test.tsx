import { expect, it, vi } from "vite-plus/test";
import { renderToReadableStream } from "react-dom/server";
import { createAdminT } from "@/i18n/admin/messages";
import { OrderStatus } from "@/enums/order";
import { orderRecipient } from "@/modules/admin/order-recipient";
import OrderDetailPage from "./page";

const mocks = vi.hoisted(() => ({
  read: vi.fn(),
  sales: [] as Record<string, unknown>[],
  locale: "zh-CN",
}));
vi.mock("@/modules/admin/orders", async (original) => ({
  ...(await original<typeof import("@/modules/admin/orders")>()),
  readAdminOrder: mocks.read,
}));
vi.mock("@/modules/customization/effect-preview-repository", () => ({
  effectPreviewUrls: vi.fn(async () => new Map()),
}));
vi.mock("@/modules/auth/session", () => ({ currentUserId: async () => 1 }));
vi.mock("@/i18n/admin/server", () => ({ getAdminT: async () => createAdminT(mocks.locale) }));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));
vi.mock("next-intl/server", () => ({ getLocale: async () => mocks.locale }));
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("Not found");
  },
}));
vi.mock("@/infrastructure/database", () => ({
  getDatabase: () => ({
    select: () => ({ from: () => ({ where: () => ({ orderBy: async () => mocks.sales }) }) }),
    execute: async () => [[]],
  }),
}));
vi.mock("../fulfillment-button", () => ({ default: () => <button>SHIP_ACTION</button> }));
vi.mock("./after-sale-button", () => ({
  default: ({ kind }: { kind: string }) => <button>{"AFTER_SALE_" + kind}</button>,
}));

const snapshot = {
  recipientName: "Example recipient",
  recipientPhone: "13800000001",
  recipientAddress: "Example street, unit 5",
};
function order(
  grant: { canFulfillOrders: boolean; canShipOrders: boolean },
  options: { missing?: boolean; status?: OrderStatus; review?: boolean } = {},
) {
  return {
    id: 7,
    number: "DEMO-7",
    userId: 2,
    userName: "Example customer",
    quantity: 0,
    amount: "25.00",
    productsAmount: "20.00",
    shippingFee: "5.00",
    discountAmount: "0.00",
    status: options.status ?? OrderStatus.PENDING_SHIPPING,
    paymentTime: new Date(),
    createdAt: new Date(),
    paymentMethod: null,
    expressCompany: null,
    expressNumber: null,
    operations: { canPack: grant.canFulfillOrders, canShip: grant.canShipOrders, canClose: false },
    canAccessReturns: options.review ?? false,
    canReviewReturns: options.review ?? false,
    audit: [],
    items: [],
    events: null,
    ...orderRecipient(options.missing ? { ...snapshot, recipientAddress: "" } : snapshot, grant),
  };
}
const params = Promise.resolve({ id: "7" });
async function render() {
  const stream = await renderToReadableStream(await OrderDetailPage({ params }));
  await stream.allReady;
  return new Response(stream).text();
}
it("renders full saved recipient and refund request only for authorized order staff", async () => {
  mocks.locale = "zh-CN";
  mocks.sales = [];
  mocks.read.mockResolvedValue(
    order({ canFulfillOrders: true, canShipOrders: true }, { review: true }),
  );
  const html = await render();
  expect(html).toContain(snapshot.recipientName);
  expect(html).toContain(snapshot.recipientAddress);
  expect(html).toContain(snapshot.recipientPhone);
  expect(html).toContain("SHIP_ACTION");
  expect(html).toContain("AFTER_SALE_refund");
});
it("hides full recipient from read-only staff; does not render actions", async () => {
  mocks.sales = [];
  mocks.read.mockResolvedValue(order({ canFulfillOrders: false, canShipOrders: false }));
  const html = await render();
  expect(html).not.toContain(snapshot.recipientName);
  expect(html).not.toContain(snapshot.recipientAddress);
  expect(html).not.toContain(snapshot.recipientPhone);
  expect(html).toContain("138****0001");
  expect(html).not.toContain("SHIP_ACTION");
  expect(html).not.toContain("AFTER_SALE_");
});
it("blocks shipment if snapshot incomplete or active after-sales; offers exact order link", async () => {
  const grant = { canFulfillOrders: true, canShipOrders: true };
  mocks.sales = [];
  mocks.read.mockResolvedValue(order(grant, { missing: true }));
  let html = await render();
  expect(html).toContain("收件信息不完整");
  expect(html).not.toContain("SHIP_ACTION");
  mocks.sales = [{ id: 9, state: "requested" }];
  mocks.read.mockResolvedValue(order(grant, { review: true }));
  html = await render();
  expect(html).toContain("/admin/after-sales?orderId=7");
  expect(html).not.toContain("SHIP_ACTION");
  expect(html).not.toContain("AFTER_SALE_");
});
it("renders localized detail and derives return/refund for a completed order", async () => {
  mocks.sales = [];
  mocks.locale = "en";
  mocks.read.mockResolvedValue(
    order(
      { canFulfillOrders: true, canShipOrders: true },
      { review: true, status: OrderStatus.COMPLETED },
    ),
  );
  const html = await render();
  expect(html).toContain("Shipping recipient");
  expect(html).toContain("Shipping address");
  expect(html).toContain("Completed");
  expect(html).toContain("AFTER_SALE_return_refund");
  expect(html).not.toContain("SHIP_ACTION");
});

it("marks local customization simulation and hides shipping action without changing recipient permission", async () => {
  mocks.locale = "en";
  mocks.sales = [];
  mocks.read.mockResolvedValue({
    ...order({ canFulfillOrders: true, canShipOrders: true }),
    localCustomizationTest: true,
    simulatedPayment: true,
  });
  const html = await render();
  expect(html).toContain("Simulated order");
  expect(html).toContain("Simulated payment (no real charge)");
  expect(html).not.toContain("Local customization simulation");
  expect(html).not.toContain("SHIP_ACTION");
  expect(html).toContain(snapshot.recipientAddress);
});
