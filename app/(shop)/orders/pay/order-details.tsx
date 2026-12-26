"use client";
import { orderSkuAttributes } from "@/modules/orders/sku-snapshot";
import { useShopT, useShopFormats } from "@/i18n/shop/client";

import shopDialog from "@/components/ui/shop-dialog";
import useCountdown from "@/hooks/useCountdown";
import useToggle from "@/hooks/useToggle";
import { useLocale } from "next-intl";
import { Order } from "@/types/order";
import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { CheckCircleIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import dayjs from "dayjs";
import duration from "dayjs/plugin/duration";
import { motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useMemo } from "react";

dayjs.extend(duration);

export default function OrderDetails({ order, timeout }: { order: Order; timeout: number }) {
  const [expanded, toggleExpanded] = useToggle();

  return (
    <section className={"shop-panel flex items-start gap-4 p-5 sm:gap-6 sm:p-8"}>
      <span className="flex size-14 shrink-0 items-center justify-center rounded-full bg-[color-mix(in_srgb,var(--color-success)_12%,transparent)]">
        <CheckCircleIcon className="size-9 text-[var(--color-success)]" aria-hidden="true" />
      </span>
      <div className={"min-w-0 flex-1 text-[var(--color-text-secondary)]"}>
        <PaymentInfo
          order={order}
          timeout={timeout}
          expanded={expanded}
          onToggle={toggleExpanded}
        />
        <motion.div
          initial={{ height: 0 }}
          animate={{ height: expanded ? "auto" : 0 }}
          className={"overflow-hidden"}
        >
          <div className={"border-primary my-5 border-t"} />
          <OrderInfo order={order} />
        </motion.div>
      </div>
    </section>
  );
}

function PaymentInfo({
  order,
  timeout,
  expanded,
  onToggle,
}: {
  order: Order;
  timeout: number;
  expanded: boolean;
  onToggle: () => void;
}) {
  const t = useShopT(),
    locale = useLocale(),
    { price } = useShopFormats();
  const router = useRouter();

  // 剩余时间（秒）
  const seconds = useMemo(() => {
    if (order) {
      return dayjs(order.createdAt).add(timeout, "minutes").diff(dayjs(), "seconds");
    }
    return 0;
  }, [order, timeout]);
  // 倒计时
  const [remaining] = useCountdown(seconds, false, () => {
    shopDialog.alert(t("shop.paymentExpired"), () => {
      router.replace("/orders");
    });
  });

  const formattedDuration = remaining === null ? "" : formatDuration(remaining, locale);

  return (
    <div className={"flex flex-wrap justify-between gap-x-5 gap-y-3"}>
      <div>
        <h3 className={"shop-heading mb-2"}>{t("shop.paymentSuccess")}</h3>
        <div className={"text-sm leading-relaxed"}>
          {t("shop.paymentWithin")}
          <span className={"mx-1 font-semibold tabular-nums text-[var(--action-text)]"}>
            {formattedDuration}
          </span>
          {t("shop.paymentTimeHint")}
        </div>
        <div hidden={expanded} className="mt-2 break-words text-sm leading-relaxed">
          {t("shop.shippingInfoColon")}
          {[order.recipientName, order.recipientPhone, order.recipientAddress].join(" ")}
        </div>
      </div>
      <div className="min-w-fit text-end">
        <div>
          {t("shop.payableColon")}
          <span className="font-semibold tabular-nums text-[var(--action-text)]">
            <span className="text-2xl">{price(order.payableAmount)}</span>
          </span>
        </div>
        <button
          className={
            "mt-2 inline-flex cursor-pointer items-center gap-1 rounded-md px-2 py-1 text-sm text-[var(--color-text-secondary)] transition-colors hover:bg-[var(--color-field)] hover:text-[var(--action-text)]"
          }
          type="button"
          aria-expanded={expanded}
          onClick={onToggle}
        >
          {t("shop.orderDetail")}
          <ChevronDownIcon
            className={clsx("w-5 duration-200", {
              "rotate-180": expanded,
            })}
          />
        </button>
      </div>
    </div>
  );
}

function OrderInfo({ order }: { order: Order }) {
  const t = useShopT();
  return (
    <div className={"flex"}>
      <div
        className={
          "grid min-w-0 grid-cols-[auto_minmax(0,1fr)] gap-x-5 gap-y-2 text-sm leading-relaxed"
        }
      >
        <span>{t("shop.orderNumber")}</span>
        <span className="break-all text-[var(--action-text)]">{order.orderNumber}</span>
        <span>{t("shop.shippingInfoColon")}</span>
        <span className="min-w-0 break-words">
          {[order.recipientName, order.recipientPhone, order.recipientAddress].join(" ")}
        </span>
        <span>{t("shop.productNameColon")}</span>
        <span>
          {order.items.map((item) => (
            <span key={item.id}>
              {item.productName} {item.skuName}
              {orderSkuAttributes(item.skuAttributes) && (
                <span className="ms-1 text-xs text-[var(--color-text-secondary)]">
                  ({orderSkuAttributes(item.skuAttributes)})
                </span>
              )}
              <span className={"ms-1 text-[var(--color-text-secondary)]"}>x {item.quantity}</span>
              <br />
            </span>
          ))}
        </span>
      </div>
    </div>
  );
}

function formatDuration(totalSeconds: number, locale: string) {
  const d = dayjs.duration(totalSeconds, "seconds");
  // 提取时、分、秒
  const hours = Math.floor(d.asHours());
  const minutes = d.minutes();
  const seconds = d.seconds();

  // 构建结果
  const parts: string[] = [];

  if (hours > 0) {
    parts.push(
      new Intl.NumberFormat(locale, { style: "unit", unit: "hour", unitDisplay: "short" }).format(
        hours,
      ),
    );
  }
  if (minutes > 0) {
    parts.push(
      new Intl.NumberFormat(locale, { style: "unit", unit: "minute", unitDisplay: "short" }).format(
        minutes,
      ),
    );
  }
  if (seconds > 0) {
    parts.push(
      new Intl.NumberFormat(locale, { style: "unit", unit: "second", unitDisplay: "short" }).format(
        seconds,
      ),
    );
  }

  return parts.join("");
}
