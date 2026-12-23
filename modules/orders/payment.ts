import type { PaymentMethod } from "@/enums/order";
import { getDatabase } from "@/infrastructure/database";
import { getRedis } from "@/infrastructure/redis";
import { confirmPayment } from "./confirm-payment";

export async function handlePaySuccess(id: number, paymentMethod: PaymentMethod) {
  const changed = await confirmPayment(getDatabase(), id, paymentMethod);
  if (changed) await getRedis().publish("order_paid", id.toString());
}
