import { isMissingMysqlTable } from "@/infrastructure/mysql-errors";
import { getDatabase } from "@/infrastructure/database";
import type { RowDataPacket } from "mysql2/promise";
/** Reclaim expired, abandoned cart previews only. An order FK makes the
 * order-linked bytes non-removable by even a concurrent cleanup. */
export async function cleanupEffectPreviews() {
  const pool = getDatabase().$client;
  const abandoned =
    "e.created_at<UTC_TIMESTAMP(3)-INTERVAL 1 DAY AND NOT EXISTS(SELECT 1 FROM cart_items c WHERE c.user_id=e.user_id AND c.product_id=e.product_id AND c.sku_id=e.sku_id AND c.line_key=e.line_key) AND NOT EXISTS(SELECT 1 FROM customization_effect_preview_orders l WHERE l.preview_id=e.preview_id)";
  try {
    const [rows] = await pool.execute<RowDataPacket[]>(
      `SELECT e.preview_id FROM customization_effect_previews e WHERE ${abandoned} ORDER BY e.created_at LIMIT 100`,
    );
    for (const row of rows)
      await pool.execute(
        `DELETE FROM customization_effect_previews e WHERE e.preview_id=? AND ${abandoned}`,
        [row.preview_id],
      );
  } catch (error) {
    if (!isMissingMysqlTable(error)) throw error;
  }
}
