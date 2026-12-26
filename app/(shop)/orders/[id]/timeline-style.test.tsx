import { renderToStaticMarkup } from "react-dom/server";
import { it, expect, vi } from "vite-plus/test";
import { OrderStatus } from "@/enums/order";
import ProgressBar from "./progress-bar";
import ExpressTimeline from "./express-timeline";

vi.mock("@/i18n/shop/client", () => ({ useShopT: () => (key: string) => key }));
vi.mock("@/i18n/shop/server", () => ({ getShopT: async () => (key: string) => key }));
vi.mock("next-intl", () => ({ useLocale: () => "en" }));
vi.mock("next-intl/server", () => ({ getLocale: async () => "en" }));

it("renders all order progress steps and their dates with logical rounded ends", () => {
  const events = { createdAt: new Date("2026-01-01T12:00:00Z") } as Parameters<
    typeof ProgressBar
  >[0]["events"];
  const markup = renderToStaticMarkup(
    <ProgressBar events={events} status={OrderStatus.PENDING_PACKING} />,
  );
  for (const step of ["stepOrder", "stepPay", "stepPack", "stepShip", "stepComplete"])
    expect(markup).toContain(step);
  expect(markup).toContain("rounded-s-[20px]");
  expect(markup).toContain("rounded-e-[20px]");
  expect(markup).toContain("Jan");
});

it("timeline retains real carrier, tracking number, and recorded events", async () => {
  const order = {
    createdAt: new Date("2026-01-01T12:00:00Z"),
    expressCompany: "Fixture carrier",
    expressNumber: "ABC123",
  } as unknown as Parameters<typeof ExpressTimeline>[0]["order"];
  const markup = renderToStaticMarkup(await ExpressTimeline({ order }));
  expect(markup).toContain("Fixture carrier");
  expect(markup).toContain("ABC123");
  expect(markup).toContain("shop.orderCreated");
  expect(markup).toContain("shop.trackingHint");
  expect(markup).toContain("before:start-0");
});

it("the oldest real event terminates its connecting line even when the tracking hint follows", async () => {
  const order = {
    createdAt: new Date("2026-01-01T12:00:00Z"),
    paymentTime: new Date("2026-01-02T12:00:00Z"),
    expressCompany: "Fixture carrier",
  } as unknown as Parameters<typeof ExpressTimeline>[0]["order"];
  const markup = renderToStaticMarkup(await ExpressTimeline({ order }));
  expect(markup.indexOf("shop.paymentCompleted")).toBeLessThan(markup.indexOf("shop.orderCreated"));
  expect(markup).toMatch(/last-of-type:after:hidden[^"]*"[^>]*>shop\.orderCreated[^<]*<\/div><p/);
  expect(markup).not.toContain("last:after:w-0");
});

it.each([
  ["SIMULATED", "SIMULATED-123"],
  ["Fixture carrier", "SIMULATED-123"],
])(
  "shows events but never presents simulated courier or tracking details",
  async (company, tracking) => {
    const order = {
      createdAt: new Date("2026-01-01T12:00:00Z"),
      paymentTime: new Date("2026-01-02T12:00:00Z"),
      expressCompany: company,
      expressNumber: tracking,
    } as unknown as Parameters<typeof ExpressTimeline>[0]["order"];
    const markup = renderToStaticMarkup(await ExpressTimeline({ order }));
    expect(markup).toContain("shop.orderCreated");
    expect(markup).toContain("shop.paymentCompleted");
    expect(markup).not.toContain(company);
    expect(markup).not.toContain(tracking);
    expect(markup).not.toContain("shop.carrier");
    expect(markup).not.toContain("shop.trackingNumber");
    expect(markup).not.toContain("shop.simulatedTrackingHint");
  },
);

it("manual shipping details on a simulated order remain visible without encouraging real tracking", async () => {
  const order = {
    createdAt: new Date("2026-01-01T12:00:00Z"),
    paymentTime: new Date("2026-01-02T12:00:00Z"),
    paymentOrderNumber: "SIMULATED-payment-fixture",
    expressCompany: "Manually entered carrier",
    expressNumber: "MANUAL-TRACK-123",
  } as unknown as Parameters<typeof ExpressTimeline>[0]["order"];
  const markup = renderToStaticMarkup(await ExpressTimeline({ order }));
  expect(markup).toContain("Manually entered carrier");
  expect(markup).toContain("MANUAL-TRACK-123");
  expect(markup).toContain("shop.carrier");
  expect(markup).toContain("shop.trackingNumber");
  expect(markup).not.toContain("shop.trackingHint");
  expect(markup).not.toContain("shop.simulatedTrackingHint");
  expect(markup).not.toContain("<a");
});
