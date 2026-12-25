import { orderMessages } from "@/i18n/admin/orders";
import type { createAdminT } from "@/i18n/admin/messages";
type OrderErrorKey = Extract<keyof typeof orderMessages, `order.error.${string}`>;
const messages = Object.keys(orderMessages).filter((key) =>
  key.startsWith("order.error."),
) as OrderErrorKey[];
export function orderError(message: string, t: ReturnType<typeof createAdminT>) {
  const key = messages.find((key) => orderMessages[key][0] === message);
  return key ? t(key) : message;
}
