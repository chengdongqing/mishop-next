import { sql } from "drizzle-orm";
import type { Transaction } from "@/infrastructure/database";
import { buyerUploadDescriptorSchema, type BuyerUploadDescriptor } from "./buyer-upload-image";
/** Only locked checkout may create immutable linkage; races with GC fail closed. */
export async function lockAndLinkBuyerUploads(
  tx: Transaction,
  userId: number,
  orderId: number,
  orderItemId: number,
  uploads: readonly BuyerUploadDescriptor[],
) {
  for (const raw of uploads) {
    const d = buyerUploadDescriptorSchema.parse(raw);
    const [rows] = await tx.execute(
      sql`SELECT u.upload_id FROM customization_buyer_uploads u JOIN orders o ON o.id=${orderId} AND o.user_id=u.user_id JOIN order_items i ON i.id=${orderItemId} AND i.order_id=o.id AND i.product_id=u.product_id AND i.sku_id=u.sku_id WHERE u.upload_id=${d.uploadId} AND JSON_SEARCH(i.customization,'one',u.upload_id,NULL,'$.production.uploads[*].uploadId') IS NOT NULL AND u.user_id=${userId} AND u.product_id=${d.productId} AND u.sku_id=${d.skuId} AND u.design_revision=${d.designRevision} AND u.artwork_id=${d.artworkId} AND u.template_id=${d.templateId} AND u.layer_id=${d.layerId} AND u.original_sha256=${d.originalSha256} AND u.print_sha256=${d.printSha256} AND u.width=${d.width} AND u.height=${d.height} FOR UPDATE`,
    );
    if ((rows as unknown as { upload_id: string }[]).length !== 1)
      throw Error("Buyer upload changed");
    await tx.execute(
      sql`INSERT INTO customization_buyer_upload_orders(upload_id,order_id,order_item_id) VALUES(${d.uploadId},${orderId},${orderItemId})`,
    );
  }
}
