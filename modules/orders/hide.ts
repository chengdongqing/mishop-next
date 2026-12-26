import type { Database } from "@/infrastructure/database";
import { OrderStatus } from "@/enums/order";
import { afterSaleRequests, orders } from "@/lib/schema";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { activeStates } from "@/modules/after-sales/states";
import { Result } from "@/lib/result";
import { positiveId } from "@/modules/cart/rules";

export const orderHideDenied = "订单无法从列表移除";
export const orderHideActiveAfterSale = "该订单有进行中的售后申请，暂不能移除";
export const orderHideFailed = "移除订单失败，请稍后重试";

/** The same orders-row lock used by after-sale creation serializes hide vs
 * request. No item, review, logistics, ledger or production data is deleted. */
export async function hideOwnedOrder(
  db: Database,
  userId: number,
  id: number,
): Promise<Result<void>> {
  if (!positiveId.safeParse(userId).success || !positiveId.safeParse(id).success)
    return Result.fail(orderHideDenied);
  return db.transaction(async (tx) => {
    const owned = and(eq(orders.id, id), eq(orders.userId, userId));
    const [order] = await tx
      .select({
        status: orders.status,
        hiddenAt: orders.buyerHiddenAt,
      })
      .from(orders)
      .where(owned)
      .for("update");
    if (!order || (order.status !== OrderStatus.COMPLETED && order.status !== OrderStatus.CANCELED))
      return Result.fail(orderHideDenied);
    const [active] = await tx
      .select({ id: afterSaleRequests.id })
      .from(afterSaleRequests)
      .where(and(eq(afterSaleRequests.orderId, id), inArray(afterSaleRequests.state, activeStates)))
      .limit(1)
      .for("update");
    if (active) return Result.fail(orderHideActiveAfterSale);
    if (order.hiddenAt) return Result.ok<void>();
    const [result] = await tx
      .update(orders)
      .set({ buyerHiddenAt: new Date(), updatedAt: sql`updated_at` })
      .where(
        and(
          owned,
          isNull(orders.buyerHiddenAt),
          inArray(orders.status, [OrderStatus.COMPLETED, OrderStatus.CANCELED]),
        ),
      );
    return result.affectedRows === 1 ? Result.ok<void>() : Result.fail(orderHideDenied);
  });
}
