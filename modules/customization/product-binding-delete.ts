import "server-only";
import type { Pool, ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { BindingError, isCustomizationSchemaMissing } from "./product-binding-errors";
import { currentUserId } from "@/modules/auth/session";
import { getDatabase } from "@/infrastructure/database";

/** Removes only an unpublished configuration. Native order creation takes the
 * same meta lock before the product lock, so a purchase cannot race deletion.
 * The FK cascades association/presentation rows, never products, artwork,
 * order snapshots or production outputs. */
export async function writeCustomizationDeletion(
  pool: Pool,
  actor: number,
  productId: number,
  revision: number,
) {
  if (
    !Number.isSafeInteger(productId) ||
    productId <= 0 ||
    !Number.isSafeInteger(revision) ||
    revision <= 0
  )
    throw new BindingError("配置版本无效");
  const connection = await pool.getConnection();
  try {
    await connection.beginTransaction();
    const [meta] = await connection.execute<RowDataPacket[]>(
      "SELECT next_id FROM customization_meta WHERE id=1 FOR UPDATE",
    );
    if (meta.length !== 1) throw new BindingError("定制资源库尚未初始化");
    const [actors] = await connection.execute<RowDataPacket[]>(
      "SELECT a.user_id FROM admin_readers a INNER JOIN users u ON u.id=a.user_id WHERE a.user_id=? AND u.enabled=1 AND a.can_read_catalog=1 AND a.can_edit_catalog=1 FOR SHARE",
      [actor],
    );
    if (actors.length !== 1) throw new BindingError("当前账号没有删除商品定制的权限");
    const [host] = await connection.execute<RowDataPacket[]>(
      "SELECT id FROM products WHERE id=? FOR UPDATE",
      [productId],
    );
    if (host.length !== 1) throw new BindingError("商品不存在");
    const [configs] = await connection.execute<
      (RowDataPacket & { revision: number; published_revision: number | null })[]
    >(
      "SELECT revision,published_revision FROM product_customization_configs WHERE product_id=? FOR UPDATE",
      [productId],
    );
    if (configs[0]?.revision !== revision) throw new BindingError("配置已有更新，请刷新后重试");
    if (configs[0].published_revision !== null)
      throw new BindingError("请先撤下定制商品发布，再删除配置");
    const [active] = await connection.execute<RowDataPacket[]>(
      "SELECT i.id FROM order_items i LEFT JOIN orders o ON o.id=i.order_id WHERE i.product_id=? AND (i.line_key<>'' OR i.customization IS NOT NULL) AND (o.id IS NULL OR o.status NOT IN ('completed','canceled','refunded')) LIMIT 1",
      [productId],
    );
    if (active.length) throw new BindingError("仍有未完成的定制订单，暂不能删除");
    const [nativeJobs] = await connection.execute<RowDataPacket[]>(
      "SELECT j.event_id FROM native_print_jobs j INNER JOIN order_items i ON i.id=j.order_item_id AND i.order_id=j.order_id WHERE i.product_id=? AND j.status<>'outputs_reported' LIMIT 1",
      [productId],
    );
    // This outbox belongs to the retired optional standalone integration, not
    // the native customization schema. Some installations never created it.
    // Active order and native production guards above are still mandatory.
    let legacyJobs: RowDataPacket[] = [];
    try {
      [legacyJobs] = await connection.execute<RowDataPacket[]>(
        "SELECT j.event_id FROM pod_order_outbox j INNER JOIN order_items i ON i.id=j.order_item_id AND i.order_id=j.order_id WHERE i.product_id=? AND j.production_state<>'outputs_reported' LIMIT 1",
        [productId],
      );
    } catch (error) {
      if (!isCustomizationSchemaMissing(error)) throw error;
    }
    if (nativeJobs.length || legacyJobs.length)
      throw new BindingError("仍有未完成的定制生产任务，暂不能删除");
    const [result] = await connection.execute<ResultSetHeader>(
      "DELETE FROM product_customization_configs WHERE product_id=? AND revision=? AND published_revision IS NULL",
      [productId, revision],
    );
    if (result.affectedRows !== 1) throw new BindingError("配置已有更新，请刷新后重试");
    await connection.commit();
  } catch (error) {
    await connection.rollback();
    throw error;
  } finally {
    connection.release();
  }
}
export async function deleteCustomizationDraft(productId: number, revision: number) {
  const actor = await currentUserId();
  if (!actor) throw new BindingError("请重新登录");
  await writeCustomizationDeletion(getDatabase().$client, actor, productId, revision);
}
