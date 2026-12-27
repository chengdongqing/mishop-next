import { and, eq, inArray } from "drizzle-orm";
import type { Database, Transaction } from "@/infrastructure/database";
import { afterSaleRequests } from "@/lib/schema";
import { activeStates } from "./states";

/** Caller holds the order-row lock. A current locking read cannot use an older transaction snapshot. */
export async function activeAfterSale(tx: Transaction, orderId: number) {
  const [active] = await tx
    .select({ id: afterSaleRequests.id })
    .from(afterSaleRequests)
    .where(
      and(eq(afterSaleRequests.orderId, orderId), inArray(afterSaleRequests.state, activeStates)),
    )
    .limit(1)
    .for("update");
  return Boolean(active);
}

/** One owner-scoped batch; do not disclose request contents or identifiers. */
export async function activeOwnedAfterSaleOrders(db: Database, userId: number, orderIds: number[]) {
  if (!orderIds.length) return new Set<number>();
  const rows = await db
    .selectDistinct({ orderId: afterSaleRequests.orderId })
    .from(afterSaleRequests)
    .where(
      and(
        eq(afterSaleRequests.userId, userId),
        inArray(afterSaleRequests.orderId, orderIds),
        inArray(afterSaleRequests.state, activeStates),
      ),
    );
  return new Set(rows.map((row) => row.orderId));
}
