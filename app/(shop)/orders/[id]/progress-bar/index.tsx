"use client";

import { useShopT } from "@/i18n/shop/client";
import { useLocale } from "next-intl";
import { OrderStatus } from "@/enums/order";
import { orderEvents } from "@/lib/schema";
import clsx from "clsx";
import { useMemo } from "react";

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
    <div className="mb-[15px] h-[55px]">
      <div className="flex h-5 rounded-[20px] bg-[var(--color-bg-secondary)] text-[12px]">
        {eventOptions.map((item, index) => (
          <div key={item.timeCode} className="h-5 flex-1 text-center leading-5">
            <div
              className={clsx(
                "h-5",
                index === 0 && "rounded-s-[20px]",
                (index === eventOptions.length - 1 || index === currentStep) && "rounded-e-[20px]",
                index <= currentStep
                  ? "bg-[var(--color-success)] text-white"
                  : "text-[var(--color-text-primary)]",
              )}
            >
              {t(item.label)}
            </div>
            {!!item.datetime && (
              <div className="mt-[15px] text-[var(--color-text-muted)]">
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
