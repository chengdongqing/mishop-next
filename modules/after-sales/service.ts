import { and, count, desc, eq, inArray, or, sql } from "drizzle-orm";
import { z } from "zod";
import { getDatabase, type Transaction } from "@/infrastructure/database";
import { afterSaleEvents, afterSaleRequests, adminReaders, orders } from "@/lib/schema";
import { currentUserId } from "@/modules/auth/session";
import { OrderStatus } from "@/enums/order";
import { Result } from "@/lib/result";
import { activeStates, type AfterSaleState } from "./states";
import { requireCatalogReader } from "@/modules/admin/catalog";
import { forbidden } from "next/navigation";
const id = z.number().int().positive().safe(),
  note = z.string().trim().min(2).max(500);
const request = z.object({ orderId: id, reason: note });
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
  const actor = await currentUserId();
  if (!actor) return Result.fail("请先登录");
  const parsed = request.safeParse(raw);
  if (!parsed.success) return Result.fail("请输入有效的售后原因");
  const { orderId, reason } = parsed.data;
  return getDatabase().transaction(async (tx) => {
    const [order] = await tx
      .select({
        userId: orders.userId,
        status: orders.status,
        payment: orders.paymentTime,
        amount: orders.payableAmount,
      })
      .from(orders)
      .where(eq(orders.id, orderId))
      .for("update");
    if (
      !order ||
      order.userId !== actor ||
      !order.payment ||
      [OrderStatus.PENDING_PAYMENT, OrderStatus.CANCELED].includes(order.status)
    )
      return Result.fail("该订单不支持申请售后");
    if (await activeAfterSale(tx, orderId)) return Result.fail("该订单已有进行中的售后申请");
    const kind = [OrderStatus.PENDING_PACKING, OrderStatus.PENDING_SHIPPING].includes(order.status)
      ? "refund"
      : "return_refund";
    const [created] = await tx
      .insert(afterSaleRequests)
      .values({ orderId, userId: actor, kind, state: "requested", reason, amount: order.amount })
      .$returningId();
    await tx.insert(afterSaleEvents).values({
      requestId: created.id,
      actorId: actor,
      actorType: "customer",
      next: "requested",
      note: reason,
    });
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
    await tx
      .select({ id: orders.id })
      .from(orders)
      .where(eq(orders.id, lookup.orderId))
      .for("update");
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
export type AfterSaleSearch = { keyword: string; state?: AfterSaleState };
export async function adminAfterSales(page = 1, view: AfterSaleSearch = { keyword: "" }) {
  const reader = await requireCatalogReader("/admin/after-sales");
  if (!reader.canReviewReturns && !reader.canReceiveReturns) forbidden();
  const db = getDatabase(),
    size = 20,
    keyword = view.keyword.trim().slice(0, 100);
  const conditions = and(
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
    .groupBy(afterSaleRequests.state);
  return {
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
