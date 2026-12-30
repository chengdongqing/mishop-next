import "server-only";
import { getDatabase } from "@/infrastructure/database";
import type { RowDataPacket } from "mysql2/promise";
import { readPublishedNativeRecord, readPublishedNativeSku } from "./published-customization";
import { verifyRichNativePreview, restrictRichNativePreview } from "./native-preview-rich";
export function previewId(value: string) {
  if (!/^\d{1,16}$/.test(value) || !Number.isSafeInteger(Number(value)) || Number(value) <= 0)
    throw Error("invalid public ID");
  return Number(value);
}
export async function loadVerifiedRichNativePreview(
  productId: number,
  revision: number,
  skuId?: number,
) {
  const record = await readPublishedNativeRecord(productId);
  if (
    !record?.current ||
    record.publishedRevision !== revision ||
    (skuId !== undefined && !(await readPublishedNativeSku(record, skuId)))
  )
    throw Error("preview stale or disabled");
  const snapshot = verifyRichNativePreview(record.preview);
  if (
    !snapshot ||
    snapshot.product.id !== productId ||
    snapshot.product.name !== record.product.name
  )
    throw Error("published snapshot invalid");
  const choices =
    skuId === undefined
      ? undefined
      : record.presentation.skuRules.find((r) => r.skuId === skuId)?.designs;
  return choices ? restrictRichNativePreview(snapshot, choices) : snapshot;
}
export async function validatePreviewSku(productId: number, skuId: number) {
  if (!Number.isSafeInteger(skuId) || skuId <= 0) throw Error("invalid SKU");
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    "SELECT s.id FROM product_skus s INNER JOIN products p ON p.id=s.product_id WHERE p.enabled=1 AND p.id=? AND s.id=? AND s.deleted_at IS NULL LIMIT 1",
    [productId, skuId],
  );
  if (!rows.length) throw Error("invalid host SKU");
}
