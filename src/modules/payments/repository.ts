import { createHash } from "node:crypto";
import { and, desc, eq, isNull, sql } from "drizzle-orm";
import type { Database, Transaction } from "@/infrastructure/database";
import { paymentTimeoutMinutes } from "@/infrastructure/config";
import { publishRealtime } from "@/infrastructure/realtime";
import { OrderStatus, PaymentMethod } from "@/enums/order";
import { adminReaders, orderEvents, orderItems, orders } from "@/lib/schema";
import { isManualNativeOrderLine } from "@/modules/customization/manual-order-line";
import { assertLineSchema } from "@/modules/cart/schema-readiness";
import { cancelOrderTransaction, type CancellationSource } from "@/modules/orders/cancel";
import { paymentAttempts, paymentNotifications } from "./schema";
import {
  newMerchantReference,
  PaymentError,
  requirePayment,
  toMinor,
  type PaymentAdapter,
  type PaymentNotice,
  type PaymentPresentation,
  type PaymentProvider,
  type PaymentQueryResult,
  type RefundNotice,
} from "./protocol";

export async function paymentSchemaPresent(database: Database) {
  const [rows] = await database.execute(
    sql`SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('payment_attempts','payment_refunds','payment_notifications')`,
  );
  const count = (rows as unknown as unknown[]).length;
  // Partial migration or flag with absent schema is always unsafe. Even when
  // the enable switch is turned off, existing attempts still protect stock.
  if (
    (count !== 0 && count !== 3) ||
    (count === 0 && process.env.MISHOP_PAYMENT_SCHEMA_READY === "true")
  )
    throw new PaymentError("payment_schema_unavailable", 503);
  return count === 3;
}
export async function assertPaymentSchema(database: Database) {
  if (!(await paymentSchemaPresent(database)))
    throw new PaymentError("payment_schema_unavailable", 503);
}
export type PaymentAttempt = typeof paymentAttempts.$inferSelect;
const leaseDuration = 30_000;
function expiry(createdAt: Date) {
  return new Date(createdAt.getTime() + paymentTimeoutMinutes() * 60_000);
}
function freshLease() {
  return { leaseToken: newMerchantReference(), leaseUntil: new Date(Date.now() + leaseDuration) };
}
function present(attempt: PaymentAttempt): PaymentPresentation | null {
  return attempt.checkoutKind && attempt.checkoutValue
    ? { kind: attempt.checkoutKind, value: attempt.checkoutValue }
    : null;
}
export type PaymentCreateResult = {
  status: "pending";
  presentation: PaymentPresentation;
  expiresAt: string;
};
export async function createOwnedPayment(
  database: Database,
  userId: number,
  orderId: number,
  adapter: PaymentAdapter,
): Promise<PaymentCreateResult> {
  await assertPaymentSchema(database);
  await assertLineSchema(database, "order_items");
  const reservation = await database.transaction(async (tx) => {
    const [order] = await tx
      .select({
        id: orders.id,
        userId: orders.userId,
        status: orders.status,
        paymentTime: orders.paymentTime,
        amount: orders.payableAmount,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    requirePayment(order && order.userId === userId, "order_not_found");
    requirePayment(
      order.status === OrderStatus.PENDING_PAYMENT && !order.paymentTime,
      "order_not_payable",
    );
    const expiresAt = expiry(order.createdAt);
    requirePayment(expiresAt.getTime() > Date.now(), "payment_expired");
    const lines = await tx
      .select({
        lineKey: orderItems.lineKey,
        customization: orderItems.customization,
        productId: orderItems.productId,
        skuId: orderItems.skuId,
      })
      .from(orderItems)
      .where(eq(orderItems.orderId, orderId));
    requirePayment(lines.length > 0, "order_not_payable");
    requirePayment(
      lines.every(
        (line) =>
          (!line.lineKey && !line.customization) ||
          isManualNativeOrderLine(line.lineKey, line.customization, line.productId, line.skuId),
      ),
      "custom_payment_not_ready",
    );
    const amountMinor = toMinor(order.amount);
    const [active] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.activeOrderId, orderId))
      .for("update");
    if (active) {
      requirePayment(
        active.provider === adapter.provider &&
          active.amountMinor === amountMinor &&
          active.currency === "CNY",
        "payment_channel_locked",
      );
      requirePayment(active.expiresAt.getTime() > Date.now(), "payment_expired");
      if (active.state === "pending") {
        const presentation = present(active);
        requirePayment(presentation, "payment_creation_unconfirmed");
        return { attempt: active, presentation };
      }
      requirePayment(
        active.state === "creating" &&
          (!active.leaseUntil || active.leaseUntil.getTime() < Date.now()),
        "payment_processing",
      );
      const lease = freshLease();
      await tx.update(paymentAttempts).set(lease).where(eq(paymentAttempts.id, active.id));
      return { attempt: { ...active, ...lease }, presentation: null };
    }
    const lease = freshLease();
    const row = {
      orderId,
      activeOrderId: orderId,
      provider: adapter.provider,
      merchantTradeNo: newMerchantReference(),
      amountMinor,
      currency: "CNY" as const,
      state: "creating" as const,
      expiresAt,
      ...lease,
    };
    const [created] = await tx.insert(paymentAttempts).values(row).$returningId();
    const [attempt] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, created.id));
    requirePayment(attempt, "payment_creation_unconfirmed");
    return { attempt, presentation: null };
  });
  const attempt = reservation.attempt;
  if (reservation.presentation)
    return {
      status: "pending",
      presentation: reservation.presentation,
      expiresAt: attempt.expiresAt.toISOString(),
    };
  let presentation: PaymentPresentation;
  try {
    presentation = await adapter.create({
      merchantTradeNo: attempt.merchantTradeNo,
      orderId: attempt.orderId,
      amountMinor: attempt.amountMinor,
      currency: attempt.currency,
      expiresAt: attempt.expiresAt,
    });
    requirePayment(
      presentation.value.length <= 4096 &&
        (adapter.provider === "wechat_pay"
          ? presentation.kind === "qr" && presentation.value.startsWith("weixin://wxpay/")
          : presentation.kind === "redirect" &&
            presentation.value.startsWith("https://openapi.alipay.com/gateway.do?")),
    );
  } catch (error) {
    // A network error is not proof that no provider order exists. Retain
    // the same merchant reference and protection, allowing retry after lease.
    throw error instanceof PaymentError
      ? error
      : new PaymentError("payment_creation_unconfirmed", 503);
  }
  const result = await database.transaction(async (tx) => {
    const [order] = await tx
      .select({ status: orders.status })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    const [current] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, attempt.id))
      .for("update");
    requirePayment(
      order?.status === OrderStatus.PENDING_PAYMENT &&
        current?.activeOrderId === orderId &&
        current.state === "creating" &&
        current.leaseToken === attempt.leaseToken,
      "payment_processing",
    );
    requirePayment(current.expiresAt.getTime() > Date.now(), "payment_expired");
    await tx
      .update(paymentAttempts)
      .set({
        state: "pending",
        checkoutKind: presentation.kind,
        checkoutValue: presentation.value,
        leaseToken: null,
        leaseUntil: null,
      })
      .where(eq(paymentAttempts.id, current.id));
    return { status: "pending" as const, presentation, expiresAt: current.expiresAt.toISOString() };
  });
  return result;
}

const digest = (value: string) => createHash("sha256").update(value).digest("hex");
type Notice = PaymentNotice | RefundNotice;
export async function noticeAlreadyApplied(
  tx: Transaction,
  provider: PaymentProvider,
  kind: "payment" | "refund",
  notice: Notice,
) {
  const eventHash = digest(provider + ":" + kind + ":" + notice.notificationId);
  const payloadHash = digest(JSON.stringify(notice.result));
  const [existing] = await tx
    .select({ payloadHash: paymentNotifications.payloadHash })
    .from(paymentNotifications)
    .where(eq(paymentNotifications.eventHash, eventHash))
    .for("update");
  if (existing) {
    requirePayment(existing.payloadHash === payloadHash, "payment_notification_conflict");
    return { duplicate: true, eventHash, payloadHash };
  }
  return { duplicate: false, eventHash, payloadHash };
}
export async function recordNotice(
  tx: Transaction,
  provider: PaymentProvider,
  kind: "payment" | "refund",
  notice: Notice,
  merchantReference: string,
  keys: { eventHash: string; payloadHash: string },
) {
  await tx.insert(paymentNotifications).values({
    eventHash: keys.eventHash,
    payloadHash: keys.payloadHash,
    provider,
    kind,
    merchantReference,
  });
}

export type AppliedPayment = "paid" | "duplicate" | "ignored" | "review";
/** Input must come from a verified provider adapter. No HTTP handler can
 * construct a paid result from a redirect, client fields, or query string. */
export async function applyVerifiedPayment(
  database: Database,
  provider: PaymentProvider,
  result: PaymentQueryResult,
  notice?: PaymentNotice,
): Promise<AppliedPayment> {
  await assertPaymentSchema(database);
  const [lookup] = await database
    .select({ id: paymentAttempts.id, orderId: paymentAttempts.orderId })
    .from(paymentAttempts)
    .where(
      and(
        eq(paymentAttempts.provider, provider),
        eq(paymentAttempts.merchantTradeNo, result.merchantTradeNo),
      ),
    )
    .limit(1);
  requirePayment(lookup, "payment_reference_unknown");
  const outcome = await database.transaction(async (tx) => {
    const [order] = await tx
      .select({
        status: orders.status,
        userId: orders.userId,
        paymentTime: orders.paymentTime,
        amount: orders.payableAmount,
        paymentOrderNumber: orders.paymentOrderNumber,
      })
      .from(orders)
      .where(eq(orders.id, lookup.orderId))
      .for("update");
    const [attempt] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, lookup.id))
      .for("update");
    requirePayment(
      order &&
        attempt &&
        attempt.provider === provider &&
        attempt.merchantTradeNo === result.merchantTradeNo,
      "payment_reference_unknown",
    );
    requirePayment(attempt.state !== "simulated", "payment_reference_unknown");
    const applied = (status: AppliedPayment) => ({ status, userId: order.userId });
    const keys = notice ? await noticeAlreadyApplied(tx, provider, "payment", notice) : null;
    if (keys?.duplicate) return applied("duplicate");
    const remember = async () => {
      if (notice && keys)
        await recordNotice(tx, provider, "payment", notice, attempt.merchantTradeNo, keys);
    };
    if (result.status !== "paid") {
      await remember();
      return applied("ignored");
    }
    requirePayment(
      result.amountMinor === attempt.amountMinor &&
        result.currency === attempt.currency &&
        toMinor(order.amount) === attempt.amountMinor,
      "payment_amount_mismatch",
    );
    if (attempt.state === "paid" || attempt.state === "refunded") {
      requirePayment(
        attempt.providerTransactionId === result.transactionId &&
          order.paymentOrderNumber === result.transactionId &&
          order.paymentTime,
        "payment_notification_conflict",
      );
      await remember();
      return applied("duplicate");
    }
    if (attempt.providerTransactionId)
      requirePayment(
        attempt.providerTransactionId === result.transactionId,
        "payment_notification_conflict",
      );
    const verifiedAt = new Date();
    if (
      order.status !== OrderStatus.PENDING_PAYMENT ||
      order.paymentTime ||
      attempt.activeOrderId !== attempt.orderId ||
      attempt.state === "closed" ||
      attempt.state === "review"
    ) {
      // A trusted late/contradictory payment is a reconciliation incident,
      // never a new order fulfilment or repeat stock reservation.
      await tx
        .update(paymentAttempts)
        .set({
          state: "review",
          providerTransactionId: result.transactionId,
          paidAt: result.paidAt,
          verifiedAt,
          checkoutValue: null,
          checkoutKind: null,
          leaseToken: null,
          leaseUntil: null,
        })
        .where(eq(paymentAttempts.id, attempt.id));
      await remember();
      return applied("review");
    }
    requirePayment(
      ["creating", "pending", "closing"].includes(attempt.state),
      "payment_state_conflict",
    );
    await tx
      .update(paymentAttempts)
      .set({
        state: "paid",
        providerTransactionId: result.transactionId,
        paidAt: result.paidAt,
        verifiedAt,
        checkoutKind: null,
        checkoutValue: null,
        leaseToken: null,
        leaseUntil: null,
      })
      .where(eq(paymentAttempts.id, attempt.id));
    const [updated] = await tx
      .update(orders)
      .set({
        status: OrderStatus.PENDING_PACKING,
        paymentMethod: provider === "wechat_pay" ? PaymentMethod.WECHAT_PAY : PaymentMethod.ALIPAY,
        paymentOrderNumber: result.transactionId,
        paymentTime: result.paidAt,
      })
      .where(
        and(
          eq(orders.id, attempt.orderId),
          eq(orders.status, OrderStatus.PENDING_PAYMENT),
          isNull(orders.paymentTime),
        ),
      );
    requirePayment(updated.affectedRows === 1, "payment_state_conflict");
    const [event] = await tx
      .update(orderEvents)
      .set({ paymentAt: result.paidAt })
      .where(and(eq(orderEvents.orderId, attempt.orderId), isNull(orderEvents.paymentAt)));
    requirePayment(event.affectedRows === 1, "payment_event_conflict");
    // Payment stops at pending packing. Production files are requested separately by an operator.
    await remember();
    return applied("paid");
  });
  // Publish only committed transitions, never provider receipts or order data.
  // Delivery failure cannot roll back a verified ledger or alter the response.
  if (outcome.status === "paid" || outcome.status === "review") {
    await Promise.allSettled([
      publishRealtime({ topic: "payment", userId: outcome.userId }),
      ...(outcome.status === "paid" ? [publishRealtime({ topic: "overview" })] : []),
    ]);
  }
  return outcome.status;
}

export async function finalizeOrderCancellation(
  database: Database,
  orderId: number,
  source: CancellationSource,
) {
  const guarded = await paymentSchemaPresent(database);
  return cancelOrderTransaction(database, orderId, source, async (tx, id) => {
    if (!guarded) return;
    const [attempt] = await tx
      .select({ id: paymentAttempts.id, state: paymentAttempts.state })
      .from(paymentAttempts)
      .where(eq(paymentAttempts.activeOrderId, id))
      .for("update");
    if (!attempt) return;
    if (attempt.state !== "closed") return false;
    return async () => {
      await tx
        .update(paymentAttempts)
        .set({ activeOrderId: null })
        .where(eq(paymentAttempts.id, attempt.id));
    };
  });
}
export async function lockForCancellation(
  database: Database,
  orderId: number,
  source: CancellationSource,
) {
  if (!(await paymentSchemaPresent(database))) return { kind: "local" as const };
  return database.transaction(async (tx) => {
    if ("adminId" in source) {
      const [grant] = await tx
        .select({ allowed: adminReaders.canCloseOrders })
        .from(adminReaders)
        .where(eq(adminReaders.userId, source.adminId))
        .for("share");
      if (!grant?.allowed) return { kind: "blocked" as const };
    }
    const [order] = await tx
      .select({
        id: orders.id,
        userId: orders.userId,
        status: orders.status,
        paymentTime: orders.paymentTime,
        createdAt: orders.createdAt,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    if (
      !order ||
      order.status !== OrderStatus.PENDING_PAYMENT ||
      order.paymentTime ||
      ("userId" in source && order.userId !== source.userId) ||
      ("timeout" in source && expiry(order.createdAt) > new Date())
    )
      return { kind: "blocked" as const };
    const [attempt] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.activeOrderId, orderId))
      .for("update");
    if (!attempt || attempt.state === "closed") return { kind: "local" as const };
    if (
      attempt.state === "paid" ||
      attempt.state === "simulated" ||
      attempt.state === "refunded" ||
      attempt.state === "review" ||
      (attempt.leaseUntil && attempt.leaseUntil > new Date())
    )
      return { kind: "blocked" as const };
    const lease = freshLease();
    await tx
      .update(paymentAttempts)
      .set({ state: "closing", checkoutKind: null, checkoutValue: null, ...lease })
      .where(eq(paymentAttempts.id, attempt.id));
    return {
      kind: "provider" as const,
      attempt: { ...attempt, state: "closing" as const, ...lease },
    };
  });
}
export async function markVerifiedClosed(database: Database, attempt: PaymentAttempt) {
  return database.transaction(async (tx) => {
    const [order] = await tx
      .select({ status: orders.status, paymentTime: orders.paymentTime })
      .from(orders)
      .where(eq(orders.id, attempt.orderId))
      .for("update");
    const [current] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, attempt.id))
      .for("update");
    if (
      order?.status !== OrderStatus.PENDING_PAYMENT ||
      order.paymentTime ||
      current?.activeOrderId !== attempt.orderId ||
      current.state !== "closing" ||
      current.leaseToken !== attempt.leaseToken
    )
      return false;
    // Keep active_order_id until cancellation returns stock atomically.
    await tx
      .update(paymentAttempts)
      .set({ state: "closed", verifiedAt: new Date(), leaseToken: null, leaseUntil: null })
      .where(eq(paymentAttempts.id, attempt.id));
    return true;
  });
}

export async function paymentStatusForOwner(database: Database, userId: number, orderId: number) {
  await assertPaymentSchema(database);
  const [order] = await database
    .select({
      id: orders.id,
      userId: orders.userId,
      status: orders.status,
      paymentTime: orders.paymentTime,
    })
    .from(orders)
    .where(eq(orders.id, orderId))
    .limit(1);
  requirePayment(order?.userId === userId, "order_not_found");
  const [attempt] = await database
    .select()
    .from(paymentAttempts)
    .where(eq(paymentAttempts.orderId, orderId))
    .orderBy(desc(paymentAttempts.id))
    .limit(1);
  return { order, attempt };
}
export async function reservePaymentQuery(
  database: Database,
  attempt: PaymentAttempt,
  intervalMs = 8000,
) {
  return database.transaction(async (tx) => {
    const [order] = await tx
      .select({ id: orders.id, status: orders.status })
      .from(orders)
      .where(eq(orders.id, attempt.orderId))
      .for("update");
    const [current] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, attempt.id))
      .for("update");
    if (
      order?.status !== OrderStatus.PENDING_PAYMENT ||
      !current ||
      !["creating", "pending", "closing"].includes(current.state) ||
      (current.lastQueryAt && Date.now() - current.lastQueryAt.getTime() < intervalMs)
    )
      return false;
    await tx
      .update(paymentAttempts)
      .set({ lastQueryAt: new Date() })
      .where(eq(paymentAttempts.id, attempt.id));
    return true;
  });
}
