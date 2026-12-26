import type { Order } from "@/types/order";
import type { orderEvents } from "@/lib/schema";
import { getShopT } from "@/i18n/shop/server";
import { getLocale } from "next-intl/server";

export default async function ExpressTimeline({
  order,
  events,
}: {
  order: Order;
  events?: typeof orderEvents.$inferSelect | null;
}) {
  const t = await getShopT(),
    locale = await getLocale();
  // Internal simulated logistics records are not transferable courier/tracking details.
  const legacySimulatedLogistics =
    order.expressCompany === "SIMULATED" || order.expressNumber?.startsWith("SIMULATED-");
  const simulatedOrder =
    legacySimulatedLogistics || order.paymentOrderNumber?.startsWith("SIMULATED-");
  const progress = [
    [t("shop.orderCreated"), order.createdAt],
    [t("shop.paymentCompleted"), events?.paymentAt ?? order.paymentTime],
    [t("shop.packingCompleted"), events?.packingAt],
    [t("shop.shipped"), events?.shippedAt],
    [t("shop.receiptConfirmed"), events?.completedAt],
    [t("shop.orderCanceled"), events?.canceledAt],
  ] as const;
  return (
    <div className="mt-[15px] mb-5 border border-[var(--color-success)] px-5 pb-3 text-[12px] text-[var(--color-text-muted)]">
      {!legacySimulatedLogistics && (
        <div className="my-2.5 border-b border-[#cfeeab] leading-[30px] dark:border-[var(--color-border)]">
          <span>
            {t("shop.carrier")}
            {order.expressCompany || t("shop.notShipped")}
          </span>
          <span>
            {t("shop.trackingNumber")}
            {order.expressNumber || t("shop.notAvailable")}
          </span>
        </div>
      )}
      <div
        className={
          legacySimulatedLogistics
            ? "max-h-[120px] overflow-y-auto pt-3"
            : "max-h-[120px] overflow-y-auto"
        }
      >
        {progress
          .filter(([, time]) => !!time)
          .reverse()
          .map(([label, time]) => (
            <div
              className="relative py-1.5 ps-[18px] pe-1.5 before:absolute before:start-0 before:top-2.5 before:z-1 before:size-[7px] before:rounded-full before:bg-[var(--color-border)] before:content-[''] after:absolute after:start-[3px] after:top-2.5 after:-bottom-2.5 after:w-px after:bg-[var(--color-border)] after:content-[''] first:before:bg-[var(--color-success)] last-of-type:after:hidden"
              key={label}
            >
              {label} ·{" "}
              {new Intl.DateTimeFormat(locale, {
                dateStyle: "medium",
                timeStyle: "medium",
                timeZone: "Asia/Shanghai",
              }).format(new Date(time!))}
            </div>
          ))}
        {!simulatedOrder && (
          <p className="mt-3 text-xs text-[var(--color-text-muted)]">{t("shop.trackingHint")}</p>
        )}
      </div>
    </div>
  );
}
