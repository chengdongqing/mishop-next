import "server-only";
import { getDatabase } from "@/infrastructure/database";
import { currentUserId } from "@/modules/auth/session";
import { invalidateCatalogSearch } from "@/modules/products/search-revision";
import { lockNativePublicationMeta } from "@/modules/cart/native-publication-guard";
import {
  adminReaders,
  catalogEditEvents,
  productLabelRelations,
  products,
  productSkus,
} from "@/lib/schema";
import { eq, sql } from "drizzle-orm";
import { Result } from "@/lib/result";
import { lockedCatalog } from "./editor";

/** Only a never-published, unreferenced draft can be permanently removed.
 * Audit records, customer history, and media assets are never deleted. */
export async function deleteProductDraft(id: number, expectedName: string): Promise<Result<void>> {
  if (!Number.isSafeInteger(id) || id <= 0 || typeof expectedName !== "string")
    return Result.fail("商品信息无效");
  const actor = await currentUserId();
  if (!actor) return Result.fail("请重新登录");
  const deleted = await getDatabase().transaction(async (tx) => {
    const [grant] = await tx
      .select({
        read: adminReaders.canReadCatalog,
        edit: adminReaders.canEditCatalog,
        create: adminReaders.canCreateProduct,
      })
      .from(adminReaders)
      .where(eq(adminReaders.userId, actor))
      .for("share");
    if (!grant?.read || !grant.edit || !grant.create) return Result.fail("没有删除商品权限");
    // Follow the native publication lock order before the host and its SKUs.
    await lockNativePublicationMeta(tx);
    const snapshot = await lockedCatalog(tx, id);
    if (!snapshot || snapshot.name !== expectedName)
      return Result.fail("商品资料或库存已变化，请刷新后重新核对");
    if (snapshot.enabled) return Result.fail("仅允许删除未曾上架的草稿");
    const [checks] = await tx.execute(sql`
      SELECT
        EXISTS(SELECT 1 FROM catalog_edit_events WHERE product_id=${id} AND JSON_UNQUOTE(JSON_EXTRACT(before_data,'$.created'))='false') AS created,
        EXISTS(SELECT 1 FROM catalog_publication_events WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM products WHERE id=${id} AND (sales>0 OR launch_status IS NOT NULL)) AS published,
        EXISTS(SELECT 1 FROM order_items WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM cart_items WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM favorite_products WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM product_reviews WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM layout_brick_tab_items WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM layout_header_nav_items WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM product_customization_configs WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM customization_buyer_uploads WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM customization_effect_previews WHERE product_id=${id})
          OR EXISTS(SELECT 1 FROM product_skus k JOIN flash_sale_items i ON i.sku_id=k.id WHERE k.product_id=${id})
          OR EXISTS(SELECT 1 FROM product_skus k JOIN flash_sale_allocations a ON a.sku_id=k.id WHERE k.product_id=${id})
          OR EXISTS(SELECT 1 FROM product_skus k JOIN customer_behavior_events b ON b.sku_id=k.id WHERE k.product_id=${id})
        AS referenced
    `);
    const state = (
      checks as unknown as { created: number; published: number; referenced: number }[]
    )[0];
    if (!state?.created || state.published) return Result.fail("仅允许删除未曾上架的草稿");
    if (state.referenced) return Result.fail("商品仍有关联记录，不能删除");
    await tx.delete(productLabelRelations).where(eq(productLabelRelations.productId, id));
    // The existing FK cascades only SKU cost rows.
    await tx.delete(productSkus).where(eq(productSkus.productId, id));
    await tx.delete(products).where(eq(products.id, id));
    await tx.insert(catalogEditEvents).values({
      actorId: actor,
      productId: id,
      beforeData: snapshot,
      afterData: { deleted: true },
    });
    return Result.ok<void>();
  });
  if (deleted.ok) await invalidateCatalogSearch();
  return deleted;
}
