import { getDatabase } from "@/infrastructure/database";
import type { RowDataPacket } from "mysql2/promise";
export const validExpiry =
  "(u.expires_at>UTC_TIMESTAMP(3) OR EXISTS(SELECT 1 FROM cart_items c WHERE c.user_id=u.user_id AND JSON_SEARCH(c.customization,'one',u.upload_id,NULL,'$.production.uploads[*].uploadId') IS NOT NULL) OR EXISTS(SELECT 1 FROM customization_buyer_upload_orders l WHERE l.upload_id=u.upload_id))";
/** Remove only expired and entirely unassociated media, bounded per sweep. */
export async function cleanupBuyerUploads() {
  if (!(await buyerUploadSchemaReady())) return;
  const pool = getDatabase().$client;
  const [ids] = await pool.execute<RowDataPacket[]>(
    `SELECT u.upload_id FROM customization_buyer_uploads u WHERE NOT ${validExpiry} ORDER BY u.expires_at LIMIT 100`,
  );
  for (const row of ids)
    await pool.execute(
      `DELETE FROM customization_buyer_uploads u WHERE u.upload_id=? AND NOT ${validExpiry}`,
      [row.upload_id],
    );
}

export async function buyerUploadSchemaReady() {
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    "SELECT COUNT(*) n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('customization_buyer_uploads','customization_buyer_upload_orders')",
  );
  return Number(rows[0]?.n) === 2;
}
