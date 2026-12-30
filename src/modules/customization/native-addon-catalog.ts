import "server-only";
import { getDatabase } from "@/infrastructure/database";
import { requiresNativeCustomization } from "@/modules/customization/published-customization";
import type { RowDataPacket } from "mysql2/promise";
import type { HostPricingSku, ReadPricingSku } from "./native-addon-pricing";
/** Read-only quote-time catalog lookup. The eventual order transaction must re-run
 * with host publication/stock/price locks; do not mistake this for reservation. */
export const readNativeAddonHostSku: ReadPricingSku = async (productId, skuId) => {
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    `SELECT p.id AS product_id,s.id AS sku_id,p.name AS product_name,s.name AS sku_name,p.enabled,s.price,s.stocks,s.limits FROM products p INNER JOIN product_skus s ON s.product_id=p.id WHERE p.id=? AND s.id=? AND s.deleted_at IS NULL`,
    [productId, skuId],
  );
  if (rows.length !== 1) return null;
  const r = rows[0];
  return {
    productId: Number(r.product_id),
    skuId: Number(r.sku_id),
    name: [String(r.product_name), String(r.sku_name)].join(" "),
    price: String(r.price),
    stock: Number(r.stocks),
    limits: r.limits == null || Number(r.limits) === 0 ? null : Number(r.limits),
    enabled: r.enabled === 1 || r.enabled === true,
    requiresCustomization: await requiresNativeCustomization(productId, skuId),
  } satisfies HostPricingSku;
};
