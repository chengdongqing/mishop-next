import { OrderStatus, OrderStatusMap } from "@/enums/order";
import Decimal from "decimal.js";

const colors: Record<OrderStatus, string> = {
  pending_payment: "bg-amber-50 text-amber-800",
  pending_packing: "bg-orange-50 text-orange-800",
  pending_shipping: "bg-blue-50 text-blue-800",
  pending_delivery: "bg-indigo-50 text-indigo-800",
  completed: "bg-emerald-50 text-emerald-800",
  canceled: "bg-neutral-100 text-neutral-600",
  refunded: "bg-neutral-100 text-neutral-600",
};
export function OrderBadge({ status, label }: { status: OrderStatus; label?: string }) {
  return (
    <span
      className={
        "inline-flex whitespace-nowrap rounded-full px-2.5 py-1 text-xs font-medium " +
        colors[status]
      }
    >
      {label ?? OrderStatusMap[status]}
    </span>
  );
}
export function money(value: string | null) {
  return value == null ? "—" : "¥" + new Decimal(value).toFixed(2);
}
export function dateLabel(value: Date | null | undefined, locale = "zh-CN") {
  return value
    ? new Intl.DateTimeFormat(locale, {
        timeZone: "Asia/Shanghai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      }).format(value)
    : "—";
}
