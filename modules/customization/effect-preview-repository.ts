import "server-only";
import { randomBytes } from "node:crypto";
import type { RowDataPacket } from "mysql2/promise";
import { sql } from "drizzle-orm";
import { getDatabase, type Transaction } from "@/infrastructure/database";
import { getRedis } from "@/infrastructure/redis";
import {
  hashEffectPreview,
  MAX_EFFECT_PREVIEW_BYTES,
  MAX_EFFECT_PREVIEW_SIDE,
  type FrozenEffectPreview,
} from "./effect-preview-image";

export const effectPreviewUnavailable = "个性化效果图生成失败，请重新预览";
export const effectPreviewRateLimited = "个性化效果图请求过多，请稍后重试";
const keyPattern = /^[a-f0-9]{64}$/;
const nativeCart =
  "JSON_UNQUOTE(JSON_EXTRACT(c.customization,'$.production.kind'))='mishop.native-checkout' AND JSON_UNQUOTE(JSON_EXTRACT(c.customization,'$.designRevision'))=e.design_revision";
const nativeOrder =
  "JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.kind'))='mishop.native-checkout' AND JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.designRevision'))=e.design_revision";
const cartJoin =
  "JOIN cart_items c ON c.user_id=e.user_id AND c.sku_id=e.sku_id AND c.product_id=e.product_id AND c.line_key=e.line_key";
const orderJoin =
  "JOIN customization_effect_preview_orders l ON l.preview_id=e.preview_id JOIN order_items i ON i.id=l.order_item_id AND i.order_id=l.order_id AND i.sku_id=e.sku_id AND i.product_id=e.product_id AND i.line_key=e.line_key JOIN orders o ON o.id=l.order_id AND o.user_id=e.user_id";
const placeholders = (ids: number[]) => ids.map(() => "?").join(",");
const safeIds = (ids: readonly number[]) => [
  ...new Set(ids.filter((id) => Number.isSafeInteger(id) && id > 0)),
];
function missingTable(error: unknown) {
  for (let i = 0; i < 3 && error && typeof error === "object"; i++) {
    const e = error as { code?: string; cause?: unknown };
    if (e.code === "ER_NO_SUCH_TABLE") return true;
    error = e.cause;
  }
  return false;
}

// Bounded admitted raster operations even if a browser retries/replays requests.
// The image is display-only, so missing Redis fails this new preview add closed.
const admission = `local a=redis.call('INCR',KEYS[1]); if a==1 then redis.call('PEXPIRE',KEYS[1],10000) end; local b=redis.call('INCR',KEYS[2]); if b==1 then redis.call('PEXPIRE',KEYS[2],10000) end; if a>60 or b>4 then return 0 end; return 1`;
export async function admitEffectPreview(userId: number) {
  try {
    return (
      Number(
        await getRedis().eval(
          admission,
          2,
          "mishop:effect-preview:global",
          `mishop:effect-preview:user:${userId}`,
        ),
      ) === 1
    );
  } catch {
    return false;
  }
}

/** The existing user cart lock serializes the same trusted line. Immutable
 * first capture wins; neither re-add nor reorder changes an existing image. */
export async function freezeEffectPreview(
  tx: Transaction,
  scope: { userId: number; productId: number; skuId: number; lineKey: string; revision: string },
  image: FrozenEffectPreview,
) {
  if (
    ![scope.userId, scope.productId, scope.skuId].every(
      (id) => Number.isSafeInteger(id) && id > 0,
    ) ||
    !keyPattern.test(scope.lineKey) ||
    !keyPattern.test(scope.revision) ||
    image.bytes.length > MAX_EFFECT_PREVIEW_BYTES ||
    !image.bytes.length ||
    ![image.width, image.height].every(
      (n) => Number.isSafeInteger(n) && n > 0 && n <= MAX_EFFECT_PREVIEW_SIDE,
    ) ||
    hashEffectPreview(image.bytes) !== image.sha256
  )
    throw Error("Invalid effect preview");
  const [rows] = await tx.execute(
    sql`SELECT preview_id,product_id,design_revision FROM customization_effect_previews WHERE user_id=${scope.userId} AND sku_id=${scope.skuId} AND line_key=${scope.lineKey} FOR UPDATE`,
  );
  const existing = (rows as unknown as RowDataPacket[])[0];
  if (existing) {
    if (
      Number(existing.product_id) !== scope.productId ||
      existing.design_revision !== scope.revision
    )
      throw Error("Effect preview scope mismatch");
    return;
  }
  const [quota] = await tx.execute(
    sql`SELECT COUNT(*) AS n, COALESCE(SUM(OCTET_LENGTH(e.bytes)),0) AS total FROM customization_effect_previews e WHERE e.user_id=${scope.userId} AND NOT EXISTS(SELECT 1 FROM customization_effect_preview_orders l WHERE l.preview_id=e.preview_id)`,
  );
  const used = (quota as unknown as RowDataPacket[])[0];
  if (Number(used.n) >= 100 || Number(used.total) + image.bytes.length > 30 * 1024 * 1024)
    throw Error(effectPreviewRateLimited);
  await tx.execute(
    sql`INSERT INTO customization_effect_previews(preview_id,user_id,product_id,sku_id,line_key,design_revision,sha256,bytes,width,height) VALUES(${randomBytes(16).toString("hex")},${scope.userId},${scope.productId},${scope.skuId},${scope.lineKey},${scope.revision},${image.sha256},${image.bytes},${image.width},${image.height})`,
  );
}

/** Called within the order/cart-lock transaction before selected cart rows are
 * deleted. Historical orders without an explicit new link never gain a preview. */
export async function linkOrderEffectPreviews(tx: Transaction, userId: number, orderId: number) {
  try {
    await tx.execute(sql`INSERT INTO customization_effect_preview_orders(preview_id,order_id,order_item_id)
      SELECT e.preview_id,o.id,i.id FROM customization_effect_previews e
      JOIN cart_items c ON c.user_id=e.user_id AND c.sku_id=e.sku_id AND c.product_id=e.product_id AND c.line_key=e.line_key AND c.checked=1
      JOIN orders o ON o.id=${orderId} AND o.user_id=e.user_id
      JOIN order_items i ON i.order_id=o.id AND i.sku_id=e.sku_id AND i.product_id=e.product_id AND i.line_key=e.line_key
      WHERE e.user_id=${userId}
      AND JSON_UNQUOTE(JSON_EXTRACT(c.customization,'$.production.kind'))='mishop.native-checkout'
      AND JSON_UNQUOTE(JSON_EXTRACT(c.customization,'$.designRevision'))=e.design_revision
      AND JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.production.kind'))='mishop.native-checkout'
      AND JSON_UNQUOTE(JSON_EXTRACT(i.customization,'$.designRevision'))=e.design_revision`);
  } catch (error) {
    // Old schema has no registered preview and remains historically readable.
    // After migration, actual linkage failure must roll back the order.
    if (!missingTable(error)) throw error;
    const [tables] = await tx.execute(
      sql`SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME IN ('customization_effect_previews','customization_effect_preview_orders')`,
    );
    if (Number((tables as unknown as RowDataPacket[])[0]?.n) !== 0) throw error;
  }
}

type Line = {
  id?: number;
  lineKey?: string | null;
  customization?: { production?: Record<string, unknown> } | null;
};
export async function effectPreviewUrls(
  kind: "cart" | "orders" | "admin",
  userId: number,
  lines: readonly Line[],
  orderId?: number,
) {
  const ids = safeIds(
    lines
      .filter(
        (line) =>
          line.id &&
          line.lineKey &&
          line.customization?.production?.kind === "mishop.native-checkout",
      )
      .map((line) => line.id!),
  );
  const result = new Map<number, string>();
  if (kind === "admin" && (!Number.isSafeInteger(orderId) || !orderId || orderId < 1))
    return result;
  try {
    for (let n = 0; n < ids.length; n += 200) {
      const slice = ids.slice(n, n + 200);
      const scope =
        kind === "cart"
          ? `${cartJoin} WHERE c.user_id=? AND ${nativeCart} AND c.id IN (${placeholders(slice)})`
          : `${orderJoin} ${kind === "admin" ? "JOIN admin_readers a ON a.user_id=? AND a.can_read_orders=1 AND a.can_fulfill_orders=1 WHERE o.id=?" : "WHERE o.user_id=?"} AND ${nativeOrder} AND i.id IN (${placeholders(slice)})`;
      const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
        `SELECT ${kind === "cart" ? "c" : "i"}.id FROM customization_effect_previews e ${scope}`,
        [userId, ...(kind === "admin" ? [orderId!] : []), ...slice],
      );
      for (const row of rows) {
        const id = Number(row.id);
        if (slice.includes(id))
          result.set(
            id,
            kind === "admin"
              ? `/api/admin/orders/${orderId}/effect-preview/${id}`
              : `/api/customization/effect-previews/${kind}/${id}`,
          );
      }
    }
  } catch (error) {
    if (!missingTable(error)) console.warn("Customization effect preview metadata unavailable");
  }
  return result;
}
export function attachEffectPreview<T extends { id?: number }>(
  line: T,
  urls: ReadonlyMap<number, string>,
) {
  const url = urls.get(line.id ?? 0);
  return url ? { ...line, customizationEffectPreviewUrl: url } : line;
}

export async function readEffectPreview(
  kind: "cart" | "orders" | "admin",
  userId: number,
  itemId: number,
  orderId?: number,
) {
  if (kind === "admin" && (!Number.isSafeInteger(orderId) || !orderId || orderId < 1)) return null;
  const scope =
    kind === "cart"
      ? `${cartJoin} WHERE c.user_id=? AND c.id=? AND ${nativeCart}`
      : `${orderJoin} ${kind === "admin" ? "JOIN admin_readers a ON a.user_id=? AND a.can_read_orders=1 AND a.can_fulfill_orders=1 WHERE o.id=?" : "WHERE o.user_id=?"} AND i.id=? AND ${nativeOrder}`;
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    `SELECT e.bytes,e.sha256 FROM customization_effect_previews e ${scope} LIMIT 1`,
    [userId, ...(kind === "admin" ? [orderId!] : []), itemId],
  );
  const row = rows[0],
    bytes = row?.bytes;
  return Buffer.isBuffer(bytes) &&
    bytes.length <= MAX_EFFECT_PREVIEW_BYTES &&
    hashEffectPreview(bytes) === row.sha256
    ? bytes
    : null;
}
