"use client";

import { useShopT } from "@/i18n/shop/client";
import { useLocale } from "next-intl";
import { OrderStatus } from "@/enums/order";
import { orderEvents } from "@/lib/schema";
import clsx from "clsx";
import { useMemo } from "react";
import styles from "./styles.module.css";

type OrderEvent = typeof orderEvents.$inferSelect;

export default function ProgressBar({
  events,
  status,
}: {
  events: OrderEvent;
  status: OrderStatus;
}) {
  const t = useShopT(),
    locale = useLocale();
  const eventOptions = useMemo(() => {
    return OrderProgressOptions.map((item) => ({
      ...item,
      datetime: events[item.timeCode as keyof OrderEvent],
    }));
  }, [events]);

  const currentStep = useMemo(() => {
    return (
      OrderProgressOptions.findIndex((item) => {
        return item.statusCode === status;
      }) + 1 || 0
    );
  }, [status]);

  return (
    <div className={styles.container}>
      <div className={styles.wrapper}>
        {eventOptions.map((item, index) => (
          <div
            key={item.timeCode}
            className={clsx(
              styles.time_node,
              index <= currentStep && styles.active,
              index === currentStep && styles.last,
            )}
          >
            <div className={styles.step}>{t(item.label)}</div>
            {!!item.datetime && (
              <div className={styles.datetime}>
                {new Intl.DateTimeFormat(locale, {
                  month: "short",
                  day: "numeric",
                  hour: "numeric",
                  minute: "numeric",
                  timeZone: "Asia/Shanghai",
                }).format(new Date(String(item.datetime)))}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const OrderProgressOptions = [
  {
    label: "shop.stepOrder" as const,
    statusCode: "pending_payment",
    timeCode: "createdAt",
  },
  {
    label: "shop.stepPay" as const,
    statusCode: "pending_packing",
    timeCode: "paymentAt",
  },
  {
    label: "shop.stepPack" as const,
    statusCode: "pending_shipping",
    timeCode: "packingAt",
  },
  {
    label: "shop.stepShip" as const,
    statusCode: "pending_delivery",
    timeCode: "shippedAt",
  },
  {
    label: "shop.stepComplete" as const,
    statusCode: "completed",
    timeCode: "completedAt",
  },
];
