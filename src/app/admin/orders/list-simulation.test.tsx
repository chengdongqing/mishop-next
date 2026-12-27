import { expect, it, vi } from "vite-plus/test";
import { renderToReadableStream } from "react-dom/server";
import { OrderStatus } from "@/enums/order";
import { createAdminT } from "@/i18n/admin/messages";
import OrdersPage from "./(list)/page";

const mocks = vi.hoisted(() => ({ read: vi.fn(), locale: "zh-CN" }));
vi.mock("@/modules/admin/orders", async (original) => ({
  ...(await original<typeof import("@/modules/admin/orders")>()),
  readAdminOrders: mocks.read,
}));
vi.mock("@/i18n/admin/server", () => ({ getAdminT: async () => createAdminT(mocks.locale) }));
vi.mock("next-intl/server", () => ({ getLocale: async () => mocks.locale }));
vi.mock("@/modules/admin/catalog", () => ({
  requireCatalogReader: async () => ({ canReadOrders: true }),
}));
vi.mock("@/components/admin/collection-controls", () => ({ AdminRouteRefreshButton: () => null }));
vi.mock("@/components/ui/segmented-control", () => ({ RouteSegmentedControl: () => null }));
vi.mock("./controls", () => ({ OrderSearch: () => null }));
vi.mock("@/components/ui/pagination", () => ({ RoutePagination: () => null }));
vi.mock("../products/thumbnail", () => ({ default: () => null }));
vi.mock("./fulfillment-button", () => ({ default: () => <button>SHIP_ACTION</button> }));

const row = (id: number, localCustomizationTest: boolean, simulatedPayment: boolean) => ({
  id,
  number: `ORDER-${id}`,
  userId: 1,
  userName: "Test",
  quantity: 1,
  amount: "19.00",
  items: [],
  status: OrderStatus.PENDING_SHIPPING,
  createdAt: new Date(),
  paymentTime: new Date(),
  paymentMethod: null,
  localCustomizationTest,
  simulatedPayment,
});

it("shows one compact localized simulated badge per marked order and unchanged fulfillment gating", async () => {
  mocks.read.mockResolvedValue({
    rows: [row(1, true, false), row(2, false, true), row(3, true, true), row(4, false, false)],
    counts: [{ status: OrderStatus.PENDING_SHIPPING, total: 4 }],
    total: 4,
    current: 1,
    pageSize: 20,
    operations: { canPack: true, canShip: true, canClose: true },
    simulationAllowed: false,
  });
  for (const locale of ["zh-CN", "zh-TW", "en", "ar"]) {
    mocks.locale = locale;
    const t = createAdminT(locale);
    const stream = await renderToReadableStream(
      await OrdersPage({ searchParams: Promise.resolve({}) }),
    );
    await stream.allReady;
    const html = await new Response(stream).text();
    expect(html.split(t("order.simulationBadge"))).toHaveLength(4);
    expect(html).not.toContain(t("order.localCustomizationTest"));
    expect(html).not.toContain(t("order.payment.state.simulated"));
    expect(html.split("SHIP_ACTION")).toHaveLength(2);
  }
});
