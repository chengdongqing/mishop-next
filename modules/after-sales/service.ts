import { and, count, desc, eq, inArray, isNotNull, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type Transaction } from "@/infrastructure/database";
import { afterSaleEvents, afterSaleRequests, adminReaders, orders } from "@/lib/schema";
import { currentUserId } from "@/modules/auth/session";
import { Result } from "@/lib/result";
import { activeStates, eligibleAfterSaleKind, type AfterSaleState } from "./states";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { forbidden } from "next/navigation";
import { paymentSchemaPresent } from "@/modules/payments/repository";
import { paymentAttempts, paymentRefunds } from "@/modules/payments/schema";
import { mayProcessSimulationReference } from "@/modules/payments/simulation";
import { availablePaymentProviders } from "@/modules/payments/adapters";
const id = z.number().int().positive().safe(),
  note = z.string().trim().min(2).max(500);
const request = z.object({
  orderId: id,
  reason: note,
  expectedKind: z.enum(["refund", "return_refund"]).optional(),
});
const operation = z.discriminatedUnion("action", [
  z.object({ requestId: id, action: z.literal("withdraw") }),
  z.object({ requestId: id, action: z.literal("approve"), note }),
  z.object({ requestId: id, action: z.literal("reject"), note }),
  z.object({
    requestId: id,
    action: z.literal("ship-return"),
    company: z.string().trim().min(1).max(100),
    tracking: z
      .string()
      .trim()
      .min(3)
      .max(100)
      .regex(/^[a-zA-Z0-9-]+$/),
  }),
  z.object({ requestId: id, action: z.literal("receive-return"), note }),
]);
export async function activeAfterSale(tx: Transaction, orderId: number) {
  return (
    (
      await tx
        .select({ id: afterSaleRequests.id })
        .from(afterSaleRequests)
        .where(
          and(
            eq(afterSaleRequests.orderId, orderId),
            inArray(afterSaleRequests.state, activeStates),
          ),
        )
        .limit(1)
    ).length > 0
  );
}
export async function requestAfterSale(raw: unknown) {
  return createAfterSale(raw, "customer");
}

export async function requestAdminAfterSale(raw: unknown) {
  return createAfterSale(raw, "admin");
}

async function createAfterSale(raw: unknown, actorType: "customer" | "admin") {
  const actor = await currentUserId();
  if (!actor) return Result.fail("请先登录");
  const parsed = request.safeParse(raw);
  if (!parsed.success) return Result.fail("请输入有效的售后原因");
  const { orderId, reason, expectedKind } = parsed.data;
  return getDatabase().transaction(async (tx) => {
    if (actorType === "admin") {
      const [grant] = await tx
        .select({ read: adminReaders.canReadOrders, review: adminReaders.canReviewReturns })
        .from(adminReaders)
        .where(eq(adminReaders.userId, actor))
        .for("share");
      if (!grant?.read || !grant.review) return Result.fail("没有售后处理权限");
    }
    const [order] = await tx
      .select({
        userId: orders.userId,
        status: orders.status,
        payment: orders.paymentTime,
        paymentReference: orders.paymentOrderNumber,
        amount: orders.payableAmount,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    if (!order || (actorType === "customer" && order.userId !== actor))
      return Result.fail("该订单不支持申请售后");
    if (!mayProcessSimulationReference(order.paymentReference))
      return Result.fail("模拟支付订单仅可在本地开发环境处理");
    const kind = eligibleAfterSaleKind(order.status, Boolean(order.payment));
    if (!kind) return Result.fail("该订单不支持申请售后");
    // If the buyer saw refund-only while the order shipped concurrently, do
    // not silently convert their request into a return/refund obligation.
    if (expectedKind && expectedKind !== kind)
      return Result.fail("订单履约状态已变化，请重新确认售后类型");
    if (await activeAfterSale(tx, orderId)) return Result.fail("该订单已有进行中的售后申请");
    const [created] = await tx
      .insert(afterSaleRequests)
      .values({
        orderId,
        userId: order.userId,
        kind,
        state: "requested",
        reason,
        amount: order.amount,
      })
      .$returningId();
    await tx.insert(afterSaleEvents).values({
      requestId: created.id,
      actorId: actor,
      actorType,
      next: "requested",
      note: reason,
    });
    // Hiding a finished order is only a customer-view choice. A later valid
    // support request makes it visible again, atomically under the order lock.
    await tx
      .update(orders)
      .set({ buyerHiddenAt: null, updatedAt: sql`updated_at` })
      .where(and(eq(orders.id, orderId), isNotNull(orders.buyerHiddenAt)));
    return Result.ok(created.id);
  });
}
export async function changeAfterSale(raw: unknown) {
  const actor = await currentUserId();
  if (!actor) return Result.fail("请先登录");
  const parsed = operation.safeParse(raw);
  if (!parsed.success) return Result.fail("操作资料不完整");
  const data = parsed.data,
    admin = ["approve", "reject", "receive-return"].includes(data.action);
  return getDatabase().transaction(async (tx) => {
    if (admin) {
      const [grant] = await tx
        .select({
          allowed:
            data.action === "receive-return"
              ? adminReaders.canReceiveReturns
              : adminReaders.canReviewReturns,
        })
        .from(adminReaders)
        .where(eq(adminReaders.userId, actor))
        .for("share");
      if (!grant?.allowed) return Result.fail("没有售后处理权限");
    }
    const [lookup] = await tx
      .select({ orderId: afterSaleRequests.orderId })
      .from(afterSaleRequests)
      .where(eq(afterSaleRequests.id, data.requestId));
    if (!lookup) return Result.fail("售后申请不存在");
    const [order] = await tx
      .select({ id: orders.id, paymentReference: orders.paymentOrderNumber })
      .from(orders)
      .where(eq(orders.id, lookup.orderId))
      .for("update");
    if (!order || !mayProcessSimulationReference(order.paymentReference))
      return Result.fail("模拟支付订单仅可在本地开发环境处理");
    const [row] = await tx
      .select()
      .from(afterSaleRequests)
      .where(eq(afterSaleRequests.id, data.requestId))
      .for("update");
    if (!row || (!admin && row.userId !== actor)) return Result.fail("售后申请不存在");
    let next: AfterSaleState;
    switch (data.action) {
      case "withdraw":
        if (row.state !== "requested") return Result.fail("当前状态不可撤回");
        next = "withdrawn";
        break;
      case "approve":
        if (row.state !== "requested") return Result.fail("申请已处理");
        next = row.kind === "refund" ? "refund_pending" : "return_required";
        break;
      case "reject":
        if (row.state !== "requested") return Result.fail("申请已处理");
        next = "rejected";
        break;
      case "ship-return":
        if (row.state !== "return_required") return Result.fail("当前无需寄回");
        next = "return_sent";
        break;
      case "receive-return":
        if (row.state !== "return_sent") return Result.fail("需等待客户提交退货运单");
        next = "refund_pending";
        break;
    }
    const eventNote =
      "note" in data
        ? data.note
        : data.action === "ship-return"
          ? data.company + " " + data.tracking
          : null;
    await tx
      .update(afterSaleRequests)
      .set({
        state: next,
        ...("note" in data ? { response: data.note } : {}),
        ...(data.action === "ship-return"
          ? { expressCompany: data.company, expressNumber: data.tracking }
          : {}),
      })
      .where(eq(afterSaleRequests.id, row.id));
    await tx.insert(afterSaleEvents).values({
      requestId: row.id,
      actorId: actor,
      actorType: admin ? "admin" : "customer",
      previous: row.state,
      next,
      note: eventNote,
    });
    return Result.ok();
  });
}
export async function customerAfterSales(orderId: number) {
  const actor = await currentUserId();
  if (!actor) return [];
  return getDatabase()
    .select()
    .from(afterSaleRequests)
    .where(and(eq(afterSaleRequests.orderId, orderId), eq(afterSaleRequests.userId, actor)))
    .orderBy(desc(afterSaleRequests.id));
}
export type AfterSaleSearch = { keyword: string; state?: AfterSaleState; orderId?: number };
export async function adminAfterSales(page = 1, view: AfterSaleSearch = { keyword: "" }) {
  const reader = await requireCatalogReader("/admin/after-sales");
  if (!reader.canReviewReturns && !reader.canReceiveReturns) forbidden();
  const db = getDatabase(),
    size = 20,
    keyword = view.keyword.trim().slice(0, 100);
  const conditions = and(
    view.orderId ? eq(afterSaleRequests.orderId, view.orderId) : undefined,
    view.state ? eq(afterSaleRequests.state, view.state) : undefined,
    keyword
      ? or(
          sql`locate(${keyword},${orders.orderNumber})>0`,
          sql`locate(${keyword},${afterSaleRequests.reason})>0`,
          /^\d+$/.test(keyword) && Number.isSafeInteger(Number(keyword))
            ? eq(afterSaleRequests.id, Number(keyword))
            : undefined,
        )
      : undefined,
  );
  const [{ total }] = await db
    .select({ total: count() })
    .from(afterSaleRequests)
    .innerJoin(orders, eq(orders.id, afterSaleRequests.orderId))
    .where(conditions);
  const current = Math.max(1, Math.min(page, Math.ceil(total / size)));
  const rows = await db
    .select({ request: afterSaleRequests, number: orders.orderNumber })
    .from(afterSaleRequests)
    .innerJoin(orders, eq(orders.id, afterSaleRequests.orderId))
    .where(conditions)
    .orderBy(desc(afterSaleRequests.id))
    .limit(size)
    .offset((current - 1) * size);
  const events = rows.length
    ? await db
        .select()
        .from(afterSaleEvents)
        .where(
          inArray(
            afterSaleEvents.requestId,
            rows.map((row) => row.request.id),
          ),
        )
        .orderBy(afterSaleEvents.id)
    : [];
  const counts = await db
    .select({ state: afterSaleRequests.state, total: count() })
    .from(afterSaleRequests)
    .where(view.orderId ? eq(afterSaleRequests.orderId, view.orderId) : undefined)
    .groupBy(afterSaleRequests.state);
  const refundDetails: Record<number, { available: boolean; state: string | null }> = {};
  const pending = rows.filter((row) => row.request.state === "refund_pending");
  if (
    reader.canReadOrders &&
    reader.canReviewReturns &&
    pending.length &&
    (await paymentSchemaPresent(db))
  ) {
    const available = availablePaymentProviders();
    const payments = await db
      .select({
        orderId: paymentAttempts.orderId,
        provider: paymentAttempts.provider,
        verifiedAt: paymentAttempts.verifiedAt,
        state: paymentAttempts.state,
      })
      .from(paymentAttempts)
      .where(
        inArray(
          paymentAttempts.activeOrderId,
          pending.map((row) => row.request.orderId),
        ),
      );
    const refunds = await db
      .select({ afterSaleId: paymentRefunds.afterSaleId, state: paymentRefunds.state })
      .from(paymentRefunds)
      .where(
        inArray(
          paymentRefunds.afterSaleId,
          pending.map((row) => row.request.id),
        ),
      );
    for (const row of pending) {
      const paid = payments.find(
        (payment) =>
          payment.orderId === row.request.orderId && payment.state === "paid" && payment.verifiedAt,
      );
      refundDetails[row.request.id] = {
        available: Boolean(paid && available.includes(paid.provider)),
        state: refunds.find((refund) => refund.afterSaleId === row.request.id)?.state ?? null,
      };
    }
  }
  return {
    refundDetails,
    canReview: reader.canReviewReturns,
    canReceive: reader.canReceiveReturns,
    rows,
    events: Object.groupBy(events, (event) => event.requestId),
    counts,
    total,
    current,
    size,
  };
}
