import { releaseFlashReservation } from "@/modules/flash-sale/order";
import { and, eq, inArray, sql } from "drizzle-orm";
import type { Database } from "@/infrastructure/database";
import { publishRealtime } from "@/infrastructure/realtime";
import { OrderStatus } from "@/enums/order";
import {
  adminReaders,
  afterSaleEvents,
  afterSaleRequests,
  orderEvents,
  orderItems,
  orders,
  productSkus,
} from "@/lib/schema";
import { skuQuantities } from "@/modules/cart/rules";
import { configuredPaymentAdapter } from "./adapters";
import {
  assertPaymentSchema,
  noticeAlreadyApplied,
  paymentSchemaPresent,
  recordNotice,
  type PaymentAttempt,
} from "./repository";
import { paymentAttempts, paymentRefunds } from "./schema";
import {
  newMerchantReference,
  PaymentError,
  requirePayment,
  toMinor,
  type PaymentAdapter,
  type PaymentProvider,
  type RefundInput,
  type RefundNotice,
  type RefundResult,
} from "./protocol";

type RefundRow = typeof paymentRefunds.$inferSelect;
const resolveDefault = configuredPaymentAdapter;
function refundInput(payment: PaymentAttempt, refund: RefundRow): RefundInput {
  requirePayment(
    payment.providerTransactionId &&
      payment.verifiedAt &&
      payment.amountMinor === refund.totalMinor &&
      payment.currency === refund.currency,
    "refund_payment_unverified",
  );
  return {
    merchantTradeNo: payment.merchantTradeNo,
    merchantRefundNo: refund.merchantRefundNo,
    transactionId: payment.providerTransactionId,
    totalMinor: refund.totalMinor,
    refundMinor: refund.amountMinor,
    currency: refund.currency,
  };
}

/** An authorized reviewer explicitly reserves a whole-order refund.
 * No provider call while holding a DB transaction; stable merchant refund
 * reference means retries cannot create a second refund. */
export async function startWholeOrderRefund(
  database: Database,
  actor: number,
  afterSaleId: number,
  resolve: (provider: PaymentProvider) => PaymentAdapter = resolveDefault,
) {
  await assertPaymentSchema(database);
  const [lookup] = await database
    .select({ orderId: afterSaleRequests.orderId })
    .from(afterSaleRequests)
    .where(eq(afterSaleRequests.id, afterSaleId))
    .limit(1);
  requirePayment(lookup, "refund_not_found");
  const reservation = await database.transaction(async (tx) => {
    const [grant] = await tx
      .select({ read: adminReaders.canReadOrders, review: adminReaders.canReviewReturns })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actor))
      .for("share");
    requirePayment(grant?.read && grant.review, "refund_permission_denied");
    const [order] = await tx
      .select({
        status: orders.status,
        paymentTime: orders.paymentTime,
        amount: orders.payableAmount,
        reference: orders.paymentOrderNumber,
        userId: orders.userId,
      })
      .from(orders)
      .where(eq(orders.id, lookup.orderId))
      .for("update");
    const [payment] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.activeOrderId, lookup.orderId))
      .for("update");
    const [request] = await tx
      .select()
      .from(afterSaleRequests)
      .where(eq(afterSaleRequests.id, afterSaleId))
      .for("update");
    requirePayment(
      order &&
        request &&
        request.orderId === lookup.orderId &&
        request.userId === order.userId &&
        order.paymentTime,
      "refund_not_eligible",
    );
    requirePayment(
      request.state === "refund_pending" &&
        [
          OrderStatus.PENDING_PACKING,
          OrderStatus.PENDING_SHIPPING,
          OrderStatus.PENDING_DELIVERY,
          OrderStatus.COMPLETED,
        ].includes(order.status),
      "refund_not_eligible",
    );
    requirePayment(
      request.kind === "refund"
        ? [OrderStatus.PENDING_PACKING, OrderStatus.PENDING_SHIPPING].includes(order.status)
        : [OrderStatus.PENDING_DELIVERY, OrderStatus.COMPLETED].includes(order.status),
      "refund_not_eligible",
    );
    requirePayment(
      payment?.state === "paid" &&
        payment.providerTransactionId &&
        payment.verifiedAt &&
        payment.providerTransactionId === order.reference &&
        payment.amountMinor === toMinor(order.amount) &&
        payment.amountMinor === toMinor(request.amount),
      "refund_payment_unverified",
    );
    // Resolving configuration is local-only; no ledger row for disabled provider.
    const adapter = resolve(payment.provider);
    const [existing] = await tx
      .select()
      .from(paymentRefunds)
      .where(eq(paymentRefunds.orderId, lookup.orderId))
      .for("update");
    if (existing) {
      requirePayment(
        existing.afterSaleId === afterSaleId && existing.paymentAttemptId === payment.id,
        "refund_duplicate",
      );
      if (existing.state === "failed" || existing.state === "review")
        return { refund: existing, payment, adapter, mode: "query" as const };
      if (existing.state === "pending")
        return { refund: existing, payment, adapter, mode: "query" as const };
      if (existing.state === "succeeded")
        return { refund: existing, payment, adapter, mode: "complete" as const };
      if (existing.leaseUntil && existing.leaseUntil > new Date())
        return { refund: existing, payment, adapter, mode: "wait" as const };
      const lease = {
        leaseToken: newMerchantReference(),
        leaseUntil: new Date(Date.now() + 30_000),
      };
      await tx.update(paymentRefunds).set(lease).where(eq(paymentRefunds.id, existing.id));
      return { refund: { ...existing, ...lease }, payment, adapter, mode: "retry" as const };
    }
    const lease = { leaseToken: newMerchantReference(), leaseUntil: new Date(Date.now() + 30_000) };
    const [created] = await tx
      .insert(paymentRefunds)
      .values({
        orderId: lookup.orderId,
        afterSaleId,
        paymentAttemptId: payment.id,
        provider: payment.provider,
        merchantRefundNo: newMerchantReference(),
        amountMinor: payment.amountMinor,
        totalMinor: payment.amountMinor,
        currency: payment.currency,
        state: "creating",
        requestedBy: actor,
        ...lease,
      })
      .$returningId();
    const [refund] = await tx
      .select()
      .from(paymentRefunds)
      .where(eq(paymentRefunds.id, created.id));
    requirePayment(refund, "refund_submission_unconfirmed");
    return { refund, payment, adapter, mode: "create" as const };
  });
  const { refund, payment, adapter, mode } = reservation;
  if (mode === "complete") return "succeeded" as const;
  if (mode === "wait") return "pending" as const;
  const input = refundInput(payment, refund);
  try {
    if (mode === "query") return await refreshRefundByRow(database, refund, payment, adapter, true);
    if (mode === "retry") {
      // Reconcile before retry, using the same id even after a timeout.
      const query = await adapter.queryRefund(input);
      if (query.status !== "not_found" && query.status !== "unknown")
        return applyVerifiedRefund(database, adapter.provider, query);
    }
    const result = await adapter.refund(input);
    if (result.status === "unknown" || result.status === "not_found") {
      // A signed Alipay accepted response isn't proof of funds movement.
      // Keep pending and reconcile with signed refund query.
      await database.transaction(async (tx) => {
        await tx
          .select({ id: orders.id })
          .from(orders)
          .where(eq(orders.id, refund.orderId))
          .for("update");
        const [row] = await tx
          .select()
          .from(paymentRefunds)
          .where(eq(paymentRefunds.id, refund.id))
          .for("update");
        if (row?.state === "creating" && row.leaseToken === refund.leaseToken)
          await tx
            .update(paymentRefunds)
            .set({ state: "pending", leaseToken: null, leaseUntil: null })
            .where(eq(paymentRefunds.id, row.id));
      });
      return "pending";
    }
    return await applyVerifiedRefund(database, adapter.provider, result);
  } catch (error) {
    // Never roll back the reserved merchant reference or create a new one.
    // After lease expiry an explicit retry queries/reuses this precise ID.
    if (error instanceof PaymentError && error.code === "refund_payment_unverified") throw error;
    return "pending";
  }
}

export type AppliedRefund = "pending" | "succeeded" | "failed" | "review";
export async function applyVerifiedRefund(
  database: Database,
  provider: PaymentProvider,
  result: RefundResult,
  notice?: RefundNotice,
): Promise<AppliedRefund> {
  await assertPaymentSchema(database);
  const [lookup] = await database
    .select({ id: paymentRefunds.id, orderId: paymentRefunds.orderId })
    .from(paymentRefunds)
    .where(
      and(
        eq(paymentRefunds.provider, provider),
        eq(paymentRefunds.merchantRefundNo, result.merchantRefundNo),
      ),
    )
    .limit(1);
  requirePayment(lookup, "refund_not_found");
  const committed = await database.transaction(async (tx) => {
    const [order] = await tx
      .select({
        status: orders.status,
        paymentTime: orders.paymentTime,
        paymentOrderNumber: orders.paymentOrderNumber,
        amount: orders.payableAmount,
        userId: orders.userId,
      })
      .from(orders)
      .where(eq(orders.id, lookup.orderId))
      .for("update");
    const [refund] = await tx
      .select()
      .from(paymentRefunds)
      .where(eq(paymentRefunds.id, lookup.id))
      .for("update");
    requirePayment(
      order &&
        refund &&
        refund.provider === provider &&
        refund.merchantRefundNo === result.merchantRefundNo,
      "refund_not_found",
    );
    const [payment] = await tx
      .select()
      .from(paymentAttempts)
      .where(eq(paymentAttempts.id, refund.paymentAttemptId))
      .for("update");
    const [request] = await tx
      .select()
      .from(afterSaleRequests)
      .where(eq(afterSaleRequests.id, refund.afterSaleId))
      .for("update");
    requirePayment(
      payment &&
        request &&
        payment.orderId === refund.orderId &&
        request.orderId === refund.orderId &&
        request.userId === order.userId,
      "refund_state_conflict",
    );
    const outcome = (status: AppliedRefund, changed = false, restocked = false) => ({
      status,
      userId: order.userId,
      changed,
      restocked,
    });
    const keys = notice ? await noticeAlreadyApplied(tx, provider, "refund", notice) : null;
    if (keys?.duplicate)
      return outcome(
        refund.state === "succeeded"
          ? "succeeded"
          : refund.state === "failed"
            ? "failed"
            : refund.state === "review"
              ? "review"
              : "pending",
      );
    const remember = async () => {
      if (notice && keys)
        await recordNotice(tx, provider, "refund", notice, refund.merchantRefundNo, keys);
    };
    if (result.status === "unknown" || result.status === "not_found") {
      await remember();
      return outcome(
        refund.state === "succeeded"
          ? "succeeded"
          : refund.state === "failed"
            ? "failed"
            : refund.state === "review"
              ? "review"
              : "pending",
      );
    }
    requirePayment(
      payment.provider === provider &&
        payment.merchantTradeNo === result.merchantTradeNo &&
        payment.providerTransactionId === result.transactionId &&
        payment.amountMinor === result.totalMinor &&
        result.totalMinor === refund.totalMinor &&
        result.refundMinor === refund.amountMinor &&
        refund.amountMinor === refund.totalMinor &&
        result.currency === refund.currency &&
        payment.currency === refund.currency &&
        toMinor(request.amount) === refund.amountMinor &&
        toMinor(order.amount) === refund.totalMinor &&
        order.paymentOrderNumber === result.transactionId &&
        order.paymentTime &&
        payment.verifiedAt,
      "refund_amount_mismatch",
    );
    if (refund.providerRefundId && result.providerRefundId)
      requirePayment(
        refund.providerRefundId === result.providerRefundId,
        "refund_reference_conflict",
      );
    if (refund.state === "succeeded") {
      await remember();
      return outcome("succeeded");
    }
    if (refund.state === "review") {
      await remember();
      return outcome("review");
    }
    const meta = {
      providerRefundId: result.providerRefundId ?? refund.providerRefundId,
      verifiedAt: new Date(),
      leaseToken: null,
      leaseUntil: null,
    };
    if (result.status !== "succeeded") {
      // Do not allow an old PROCESSING result to erase a terminal failure.
      const state = result.status === "failed" || refund.state === "failed" ? "failed" : "pending";
      await tx
        .update(paymentRefunds)
        .set({ ...meta, state })
        .where(eq(paymentRefunds.id, refund.id));
      await remember();
      return outcome(state, state !== refund.state);
    }
    const eligible =
      request.state === "refund_pending" &&
      payment.state === "paid" &&
      (request.kind === "refund"
        ? [OrderStatus.PENDING_PACKING, OrderStatus.PENDING_SHIPPING].includes(order.status)
        : [OrderStatus.PENDING_DELIVERY, OrderStatus.COMPLETED].includes(order.status));
    const [event] = await tx
      .select({ refundedAt: orderEvents.refundedAt, shippedAt: orderEvents.shippedAt })
      .from(orderEvents)
      .where(eq(orderEvents.orderId, refund.orderId))
      .for("update");
    if (!eligible || !event || event.refundedAt || (request.kind === "refund" && event.shippedAt)) {
      // Provider-confirmed money movement conflicts with local workflow;
      // preserve receipt for manual reconciliation without inventing stock state.
      await tx
        .update(paymentRefunds)
        .set({ ...meta, state: "review", refundedAt: result.refundedAt })
        .where(eq(paymentRefunds.id, refund.id));
      await remember();
      return outcome("review", true);
    }
    if (request.kind === "refund") {
      // Only never-shipped reserved goods are restocked. Returned goods need
      // inspection and explicit inventory actions; don't infer resale quality.
      const items = await tx
        .select({ skuId: orderItems.skuId, quantity: orderItems.quantity })
        .from(orderItems)
        .where(eq(orderItems.orderId, refund.orderId))
        .orderBy(orderItems.skuId);
      for (const [skuId, quantity] of [...skuQuantities(items)].sort(([a], [b]) => a - b)) {
        const [restock] = await tx
          .update(productSkus)
          .set({ stocks: sql`${productSkus.stocks}+${quantity}` })
          .where(eq(productSkus.id, skuId));
        requirePayment(restock.affectedRows === 1, "refund_restock_failed");
      }
      await releaseFlashReservation(tx, refund.orderId);
    }
    await tx
      .update(paymentRefunds)
      .set({ ...meta, state: "succeeded", refundedAt: result.refundedAt })
      .where(eq(paymentRefunds.id, refund.id));
    await tx
      .update(paymentAttempts)
      .set({ state: "refunded", activeOrderId: null })
      .where(eq(paymentAttempts.id, payment.id));
    await tx
      .update(afterSaleRequests)
      .set({ state: "refunded" })
      .where(eq(afterSaleRequests.id, request.id));
    await tx
      .update(orders)
      .set({ status: OrderStatus.REFUNDED })
      .where(eq(orders.id, refund.orderId));
    // If the provider doesn't expose a refund date, this is the internal time
    // of verified confirmation, not a fabricated provider settlement date.
    await tx
      .update(orderEvents)
      .set({ refundedAt: result.refundedAt ?? meta.verifiedAt })
      .where(eq(orderEvents.orderId, refund.orderId));
    await tx.insert(afterSaleEvents).values({
      requestId: request.id,
      actorId: refund.requestedBy,
      actorType: "admin",
      previous: "refund_pending",
      next: "refunded",
      note: "系统核验支付平台整单退款结果（由该管理员申请）",
    });
    await remember();
    return outcome("succeeded", true, request.kind === "refund");
  });
  if (committed.changed) {
    // Only verified refund transitions invalidate views. Returned goods are not
    // restocked automatically, so storefront refresh follows actual restock only.
    await Promise.allSettled([
      publishRealtime({ topic: "payment", userId: committed.userId }),
      publishRealtime({ topic: "overview" }),
      ...(committed.restocked ? [publishRealtime({ topic: "storefront" })] : []),
    ]);
  }
  return committed.status;
}

async function refreshRefundByRow(
  database: Database,
  refund: RefundRow,
  payment: PaymentAttempt,
  adapter: PaymentAdapter,
  manual = false,
): Promise<AppliedRefund> {
  if (refund.state === "succeeded") return "succeeded";
  if (refund.state === "review") return "review";
  const allowed = await database.transaction(async (tx) => {
    await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.id, refund.orderId))
      .for("update");
    const [row] = await tx
      .select()
      .from(paymentRefunds)
      .where(eq(paymentRefunds.id, refund.id))
      .for("update");
    if (
      !row ||
      row.state === "succeeded" ||
      row.state === "review" ||
      (row.leaseUntil && row.leaseUntil > new Date()) ||
      (row.lastQueryAt && Date.now() - row.lastQueryAt.getTime() < (manual ? 8000 : 60000))
    )
      return false;
    await tx
      .update(paymentRefunds)
      .set({ lastQueryAt: new Date() })
      .where(eq(paymentRefunds.id, row.id));
    return true;
  });
  if (!allowed) return refund.state === "failed" ? "failed" : "pending";
  try {
    const result = await adapter.queryRefund(refundInput(payment, refund));
    return applyVerifiedRefund(database, refund.provider, result);
  } catch {
    return refund.state === "failed" ? "failed" : "pending";
  }
}

/** Reconcile only explicitly requested refunds; never initiate money movement
 * from a background worker. Uses the same persisted merchant refund ID. */
export async function reconcilePendingRefunds(database: Database) {
  if (!(await paymentSchemaPresent(database))) return;
  const rows = await database
    .select()
    .from(paymentRefunds)
    .where(inArray(paymentRefunds.state, ["creating", "pending"]))
    .orderBy(paymentRefunds.lastQueryAt, paymentRefunds.id)
    .limit(20);
  for (const refund of rows) {
    try {
      const adapter = resolveDefault(refund.provider);
      const [payment] = await database
        .select()
        .from(paymentAttempts)
        .where(eq(paymentAttempts.id, refund.paymentAttemptId))
        .limit(1);
      if (payment) await refreshRefundByRow(database, refund, payment, adapter);
    } catch {
      /* leave pending; keep ledger and original refund number */
    }
  }
}
