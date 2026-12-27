import type { Transaction } from "@/infrastructure/database";
import { sql } from "drizzle-orm";
import { isMissingFlashTable } from "./policy";

type Allocation = { id: number; item_id: number; quantity: number; released_at: Date | null };
/** Call only inside the existing successful physical restock transaction after SKU locks. */
export async function releaseFlashReservation(tx: Transaction, orderId: number) {
  let allocations: Allocation[];
  try {
    const [rows] = await tx.execute(
      sql`SELECT id,item_id,quantity,released_at FROM flash_sale_allocations WHERE order_id=${orderId} ORDER BY sku_id,item_id FOR UPDATE`,
    );
    allocations = rows as unknown as Allocation[];
  } catch (error) {
    if (isMissingFlashTable(error)) return;
    throw error;
  }
  // All physical SKU locks were acquired in ascending SKU order by the caller.
  // A mixed order releases every allocation, not merely its first promotional item.
  for (const allocation of allocations) {
    if (allocation.released_at) continue;
    const [item] = await tx.execute(
      sql`UPDATE flash_sale_items SET reserved=reserved-${allocation.quantity} WHERE id=${allocation.item_id} AND reserved>=${allocation.quantity}`,
    );
    if ((item as unknown as { affectedRows: number }).affectedRows !== 1)
      throw new Error("Flash reservation restock failed");
    const [released] = await tx.execute(
      sql`UPDATE flash_sale_allocations SET released_at=UTC_TIMESTAMP(3) WHERE id=${allocation.id} AND released_at IS NULL`,
    );
    if ((released as unknown as { affectedRows: number }).affectedRows !== 1)
      throw new Error("Flash reservation already released");
  }
}
