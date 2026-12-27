import type { Database } from "@/infrastructure/database";
import type { CancellationSource } from "@/modules/orders/cancel";
import { OrderStatus } from "@/enums/order";
import { configuredPaymentAdapter } from "./adapters";
import {
  applyVerifiedPayment,
  finalizeOrderCancellation,
  lockForCancellation,
  markVerifiedClosed,
  paymentSchemaPresent,
  paymentStatusForOwner,
  reservePaymentQuery,
} from "./repository";
import type { PaymentAdapter, PaymentProvider } from "./protocol";

/** Order cancellation may call provider close only after authorization.
 * No local inventory release while provider status is uncertain. */
export async function cancelOrderSafely(
  database: Database,
  orderId: number,
  source: CancellationSource,
  resolve: (provider: PaymentProvider) => PaymentAdapter = configuredPaymentAdapter,
) {
  const lock = await lockForCancellation(database, orderId, source);
  if (lock.kind === "blocked") return false;
  if (lock.kind === "local") return finalizeOrderCancellation(database, orderId, source);
  const attempt = lock.attempt;
  try {
    const adapter = resolve(attempt.provider);
    const before = await adapter.query(attempt.merchantTradeNo);
    if (before.status === "paid") {
      await applyVerifiedPayment(database, attempt.provider, before);
      return false;
    }
    let closed = before.status === "closed";
    if (
      !closed &&
      (before.status === "waiting" || before.status === "not_found" || before.status === "unknown")
    ) {
      closed = await adapter.close(attempt.merchantTradeNo);
      if (!closed) {
        const after = await adapter.query(attempt.merchantTradeNo);
        if (after.status === "paid") {
          await applyVerifiedPayment(database, attempt.provider, after);
          return false;
        }
        closed = after.status === "closed";
        // An unopened PC cashier URL cannot create a valid payment after its
        // signed expiration. Require signed not-found query after grace.
        if (
          !closed &&
          attempt.provider === "alipay" &&
          before.status === "not_found" &&
          after.status === "not_found" &&
          Date.now() > attempt.expiresAt.getTime() + 5 * 60_000
        )
          closed = true;
      }
    }
    if (!closed || !(await markVerifiedClosed(database, attempt))) return false;
    return finalizeOrderCancellation(database, orderId, source);
  } catch {
    // Fail closed on missing keys, provider outage, unsigned/ambiguous replies.
    // A later worker or authorized retry may reconcile using the same attempt.
    return false;
  }
}

function terminalStatus({ order, attempt }: Awaited<ReturnType<typeof paymentStatusForOwner>>) {
  // A verified late payment must remain visible for reconciliation even if the order was canceled.
  if (attempt?.state === "review") return "review" as const;
  if (
    order.status === OrderStatus.CANCELED ||
    order.status === OrderStatus.REFUNDED ||
    attempt?.state === "refunded"
  )
    return "closed" as const;
  if (attempt?.state === "simulated") return "simulated" as const;
  if (attempt?.state === "paid" && order.paymentTime) return "paid" as const;
  return null;
}

export async function refreshOwnedPayment(
  database: Database,
  userId: number,
  orderId: number,
  resolve: (provider: PaymentProvider) => PaymentAdapter = configuredPaymentAdapter,
) {
  if (!(await paymentSchemaPresent(database))) return { status: "unavailable" as const };
  let result = await paymentStatusForOwner(database, userId, orderId);
  const status = terminalStatus(result);
  if (status) return { status };
  if (result.attempt && (await reservePaymentQuery(database, result.attempt))) {
    try {
      const query = await resolve(result.attempt.provider).query(result.attempt.merchantTradeNo);
      if (query.status === "paid")
        await applyVerifiedPayment(database, result.attempt.provider, query);
    } catch {
      /* pending: never infer payment success or close from failed query */
    }
    result = await paymentStatusForOwner(database, userId, orderId);
  }
  return { status: terminalStatus(result) ?? "pending" };
}
