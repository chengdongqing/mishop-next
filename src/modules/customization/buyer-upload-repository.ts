import { validExpiry } from "./buyer-upload-cleanup";
export { buyerUploadSchemaReady } from "./buyer-upload-cleanup";
import "server-only";
import { randomBytes } from "node:crypto";
import {
  guestOwnsUpload,
  admitGuestUpload,
  registerGuestUpload,
  reserveGuestBytes,
  type GuestOwner,
} from "./guest-owner";
import type { RowDataPacket } from "mysql2/promise";
import { getDatabase } from "@/infrastructure/database";
import {
  buyerUploadDescriptorSchema,
  buyerUploadScopeSchema,
  hashBuyerImage,
  normalizeBuyerUpload,
  type BuyerUploadDescriptor,
  type BuyerUploadScope,
} from "./buyer-upload-image";
import {
  validUploadAnswer,
  verifiedUploadPlacement,
  isNativeBuyerUploadLayer,
} from "@pod/contracts/api/native-buyer-upload";
import type { RichNativePreviewSnapshot } from "./native-preview-rich";
import type { RuntimeSelection } from "@pod/contracts/api/pod-runtime";
const object = (x: unknown): Record<string, unknown> =>
  x && typeof x === "object" && !Array.isArray(x) ? (x as Record<string, unknown>) : {};
export function approvedUploadLayer(artifact: RichNativePreviewSnapshot, scope: BuyerUploadScope) {
  if (artifact.product.id !== scope.productId || artifact.digest !== scope.designRevision)
    throw Error("Stale design");
  const art = artifact.designs.find((a) => a.id === scope.artworkId),
    template = art?.document.templates.find(
      (t) => Number(object(t).tid ?? object(t).id) === scope.templateId,
    );
  const layer = (object(template).layers as unknown[] | undefined)?.find(
    (l) => Number(object(l).layer_id ?? object(l).id) === scope.layerId,
  );
  if (!layer || !isNativeBuyerUploadLayer(layer)) throw Error("Upload layer unavailable");
  return object(layer);
}
export async function createBuyerUpload(
  userId: number | GuestOwner,
  scope: BuyerUploadScope,
  bytes: Buffer,
  crop?: unknown,
  constraints?: {
    minWidth?: number;
    minHeight?: number;
    aspectWidth?: number;
    aspectHeight?: number;
  },
) {
  const guest = typeof userId === "string" ? userId : undefined;
  if (guest && !(await admitGuestUpload(guest))) throw Error("Upload quota exceeded");
  const clean = buyerUploadScopeSchema.parse(scope),
    normalized = await normalizeBuyerUpload(bytes, crop);
  if (
    (constraints?.minWidth && normalized.originalWidth < constraints.minWidth) ||
    (constraints?.minHeight && normalized.originalHeight < constraints.minHeight)
  )
    throw Error("Minimum source resolution not met");
  if (constraints?.aspectWidth && constraints.aspectHeight) {
    const w = constraints.aspectWidth,
      h = constraints.aspectHeight;
    if (Math.abs(normalized.width * h - normalized.height * w) > 2 * Math.max(w, h))
      throw Error("Crop ratio mismatch");
  }
  const ownerId = typeof userId === "number" ? userId : 0;
  if (
    guest &&
    !(await reserveGuestBytes(guest, "upload", bytes.length + normalized.printBytes.length))
  )
    throw Error("Upload quota exceeded");
  const uploadId = randomBytes(16).toString("hex");
  const conn = await getDatabase().$client.getConnection();
  try {
    await conn.beginTransaction();
    if (ownerId) {
      await conn.execute("SELECT id FROM users WHERE id=? FOR UPDATE", [ownerId]);
      const [quota] = await conn.execute<RowDataPacket[]>(
        "SELECT COUNT(*) n, COALESCE(SUM(OCTET_LENGTH(original_bytes)+OCTET_LENGTH(print_bytes)),0) total FROM customization_buyer_uploads u WHERE user_id=? AND NOT EXISTS(SELECT 1 FROM customization_buyer_upload_orders l WHERE l.upload_id=u.upload_id) AND expires_at>UTC_TIMESTAMP(3)",
        [ownerId],
      );
      if (
        Number(quota[0].n) >= 30 ||
        Number(quota[0].total) + bytes.length + normalized.printBytes.length > 100 * 1024 * 1024
      )
        throw Error("Upload quota exceeded");
    }
    await conn.execute(
      "INSERT INTO customization_buyer_uploads(upload_id,user_id,product_id,sku_id,design_revision,artwork_id,template_id,layer_id,original_mime,original_sha256,original_bytes,print_sha256,print_bytes,width,height,expires_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,UTC_TIMESTAMP(3)+INTERVAL 1 DAY)",
      [
        uploadId,
        ownerId,
        clean.productId,
        clean.skuId,
        clean.designRevision,
        clean.artworkId,
        clean.templateId,
        clean.layerId,
        normalized.originalMime,
        normalized.originalSha256,
        bytes,
        normalized.printSha256,
        normalized.printBytes,
        normalized.width,
        normalized.height,
      ],
    );
    // Guest rows are never associated with a real account before merge.
    // The unguessable upload is readable only through its server ownership mapping.
    if (guest) await registerGuestUpload(guest, uploadId);
    await conn.commit();
    return {
      uploadId,
      previewUrl: `/api/customization/buyer-uploads/${uploadId}/preview`,
      width: normalized.width,
      height: normalized.height,
    };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
}
const selectFields =
  "u.upload_id AS uploadId,u.product_id AS productId,u.sku_id AS skuId,u.design_revision AS designRevision,u.artwork_id AS artworkId,u.template_id AS templateId,u.layer_id AS layerId,u.original_sha256 AS originalSha256,u.print_sha256 AS printSha256,u.width,u.height";
export async function resolveBuyerUploadDescriptors(
  userId: number | undefined,
  artifact: RichNativePreviewSnapshot,
  skuId: number,
  selection: RuntimeSelection,
  guest?: GuestOwner,
) {
  const descriptors: BuyerUploadDescriptor[] = [];
  for (const design of selection.designs)
    for (const answer of design.answers) {
      const value = object(answer.value);
      if (value.uploadId === undefined) continue;
      if ((!userId && !guest) || typeof value.uploadId !== "string" || descriptors.length >= 10)
        throw Error("Upload unavailable");
      const scope = {
        productId: artifact.product.id,
        skuId,
        designRevision: artifact.digest,
        artworkId: design.artworkId,
        templateId: design.templateId,
        layerId: answer.layerId,
      };
      if (!validUploadAnswer(approvedUploadLayer(artifact, scope), value))
        throw Error("Invalid upload selection");
      if (guest && !(await guestOwnsUpload(guest, value.uploadId)))
        throw Error("Upload unavailable");
      const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
        `SELECT ${selectFields} FROM customization_buyer_uploads u WHERE u.upload_id=? AND ${guest ? "(u.user_id=0 OR u.user_id=?)" : "u.user_id=?"} AND ${validExpiry}`,
        [value.uploadId, userId ?? 0],
      );
      const candidate = buyerUploadDescriptorSchema.parse(rows[0]);
      if (Object.entries(scope).some(([k, v]) => candidate[k as keyof BuyerUploadDescriptor] !== v))
        throw Error("Upload scope differs");
      if (value.placement !== undefined) verifiedUploadPlacement(value.placement, candidate);
      descriptors.push(candidate);
    }
  return descriptors;
}
export async function readFrozenBuyerPrint(
  d: BuyerUploadDescriptor,
  order?: { orderId: number; orderItemId: number },
) {
  const descriptor = buyerUploadDescriptorSchema.parse(d);
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    `SELECT print_bytes FROM customization_buyer_uploads u WHERE u.upload_id=? AND u.print_sha256=? AND u.original_sha256=? AND u.product_id=? AND u.sku_id=? AND u.design_revision=? AND u.artwork_id=? AND u.template_id=? AND u.layer_id=? ${order ? "AND EXISTS(SELECT 1 FROM customization_buyer_upload_orders l JOIN orders o ON o.id=l.order_id AND o.user_id=u.user_id JOIN order_items i ON i.id=l.order_item_id AND i.order_id=o.id AND i.product_id=u.product_id AND i.sku_id=u.sku_id WHERE l.upload_id=u.upload_id AND l.order_id=? AND l.order_item_id=? AND JSON_SEARCH(i.customization,'one',u.upload_id,NULL,'$.production.uploads[*].uploadId') IS NOT NULL)" : ""}`,
    [
      descriptor.uploadId,
      descriptor.printSha256,
      descriptor.originalSha256,
      descriptor.productId,
      descriptor.skuId,
      descriptor.designRevision,
      descriptor.artworkId,
      descriptor.templateId,
      descriptor.layerId,
      ...(order ? [order.orderId, order.orderItemId] : []),
    ],
  );
  const bytes = rows[0]?.print_bytes;
  if (!Buffer.isBuffer(bytes) || hashBuyerImage(bytes) !== descriptor.printSha256)
    throw Error("Buyer print image missing or changed");
  return bytes;
}
export async function readBuyerPreview(userId: number | GuestOwner, uploadId: string) {
  if (typeof userId === "string" && !(await guestOwnsUpload(userId, uploadId))) return null;
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    `SELECT print_bytes,print_sha256 FROM customization_buyer_uploads u WHERE u.upload_id=? AND u.user_id=? AND ${validExpiry}`,
    [uploadId, typeof userId === "number" ? userId : 0],
  );
  const bytes = rows[0]?.print_bytes;
  return Buffer.isBuffer(bytes) && hashBuyerImage(bytes) === rows[0].print_sha256 ? bytes : null;
}
export async function readOrderOriginal(
  userId: number,
  orderId: number,
  uploadId: string,
  preview = false,
) {
  const fields = preview
    ? "u.print_bytes AS original_bytes,'image/png' AS original_mime,u.print_sha256 AS original_sha256"
    : "u.original_bytes,u.original_mime,u.original_sha256";
  const [rows] = await getDatabase().$client.execute<RowDataPacket[]>(
    `SELECT ${fields} FROM customization_buyer_uploads u JOIN customization_buyer_upload_orders l ON l.upload_id=u.upload_id JOIN orders o ON o.id=l.order_id AND o.user_id=u.user_id JOIN order_items i ON i.id=l.order_item_id AND i.order_id=o.id AND i.product_id=u.product_id AND i.sku_id=u.sku_id AND JSON_SEARCH(i.customization,'one',u.upload_id,NULL,'$.production.uploads[*].uploadId') IS NOT NULL JOIN admin_readers a ON a.user_id=? AND a.can_read_orders=1 AND a.can_fulfill_orders=1 WHERE l.order_id=? AND l.upload_id=? LIMIT 1`,
    [userId, orderId, uploadId],
  );
  const r = rows[0];
  if (
    !r ||
    !Buffer.isBuffer(r.original_bytes) ||
    hashBuyerImage(r.original_bytes) !== r.original_sha256 ||
    !["image/png", "image/jpeg", "image/webp"].includes(r.original_mime)
  )
    return null;
  return { bytes: r.original_bytes, mime: r.original_mime as string };
}
