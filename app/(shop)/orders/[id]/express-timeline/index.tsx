import type { Order } from "@/types/order";
import type { orderEvents } from "@/lib/schema";
import { getShopT } from "@/i18n/shop/server";
import { getLocale } from "next-intl/server";
import styles from "./styles.module.css";

export default async function ExpressTimeline({
  order,
  events,
}: {
  order: Order;
  events?: typeof orderEvents.$inferSelect | null;
}) {
  const t = await getShopT(),
    locale = await getLocale();
  const progress = [
    [t("shop.orderCreated"), order.createdAt],
    [t("shop.paymentCompleted"), events?.paymentAt ?? order.paymentTime],
    [t("shop.packingCompleted"), events?.packingAt],
    [t("shop.shipped"), events?.shippedAt],
    [t("shop.receiptConfirmed"), events?.completedAt],
    [t("shop.orderCanceled"), events?.canceledAt],
  ] as const;
  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <span>
          {t("shop.carrier")}
          {order.expressCompany || t("shop.notShipped")}
        </span>
        <span>
          {t("shop.trackingNumber")}
          {order.expressNumber || t("shop.notAvailable")}
        </span>
      </div>
      <div className={styles.timeline}>
        {progress
          .filter(([, time]) => !!time)
          .reverse()
          .map(([label, time]) => (
            <div className={styles.time_node} key={label}>
              {label} ·{" "}
              {new Intl.DateTimeFormat(locale, {
                dateStyle: "medium",
                timeStyle: "medium",
                timeZone: "Asia/Shanghai",
              }).format(new Date(time!))}
            </div>
          ))}
        <p className="mt-3 text-xs text-neutral-500">{t("shop.trackingHint")}</p>
      </div>
    </div>
  );
}
