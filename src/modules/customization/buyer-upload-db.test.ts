import { it, expect, vi } from "vite-plus/test";
vi.mock("server-only", () => ({}));
import sharp from "sharp";
import type { RowDataPacket } from "mysql2/promise";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import {
  createBuyerUpload,
  readBuyerPreview,
  readOrderOriginal,
  readFrozenBuyerPrint,
} from "./buyer-upload-repository";
import { lockAndLinkBuyerUploads } from "./buyer-upload-link";
import { cleanupBuyerUploads } from "./buyer-upload-cleanup";
import { normalizeBuyerUpload } from "./buyer-upload-image";
it.skipIf(process.env.MISHOP_BUYER_UPLOAD_FIXTURE !== "1")(
  "private image ownership, exact order linkage, download role and orphan-only cleanup",
  async () => {
    const target = new URL(process.env.DATABASE_URL ?? "");
    if (
      target.hostname !== "127.0.0.1" ||
      target.pathname !== "/mishop_test" ||
      !target.port ||
      target.port === "3306"
    )
      throw Error("Isolated fixture guard");
    const db = getDatabase(),
      pool = db.$client;
    try {
      const original = await sharp({
          create: { width: 300, height: 300, channels: 3, background: "red" },
        })
          .jpeg()
          .toBuffer(),
        normalized = await normalizeBuyerUpload(original, {
          left: 10,
          top: 10,
          width: 200,
          height: 200,
        });
      const scope = {
        productId: 101,
        skuId: 1001,
        designRevision: "a".repeat(64),
        artworkId: 7,
        templateId: 1,
        layerId: 2,
      };
      await pool.execute(
        "INSERT INTO users(id,name,phone,password,enabled,session_version) VALUES(2,'Synthetic outsider','19900000002','unused',1,1)",
      );
      await pool.execute(
        "CREATE TABLE cart_items(id INT PRIMARY KEY AUTO_INCREMENT,user_id INT,customization JSON)",
      );
      const upload = await createBuyerUpload(1, scope, original, {
        left: 10,
        top: 10,
        width: 200,
        height: 200,
      });
      const orphan = await createBuyerUpload(1, scope, original, {
        left: 10,
        top: 10,
        width: 200,
        height: 200,
      });
      const cart = await createBuyerUpload(1, scope, original, {
        left: 10,
        top: 10,
        width: 200,
        height: 200,
      });
      expect(await readBuyerPreview(2, upload.uploadId)).toBeNull();
      expect(await readBuyerPreview(1, upload.uploadId)).toEqual(normalized.printBytes);
      const descriptor = {
        ...scope,
        uploadId: upload.uploadId,
        originalSha256: normalized.originalSha256,
        printSha256: normalized.printSha256,
        width: 200,
        height: 200,
      };
      const [items] = await pool.query<(RowDataPacket & { id: number })[]>(
        "SELECT id FROM order_items WHERE order_id=7001 LIMIT 1",
      );
      const orderItemId = Number(items[0].id);
      await pool.execute(
        "UPDATE order_items SET product_id=?,sku_id=?,customization=? WHERE id=?",
        [
          scope.productId,
          scope.skuId,
          JSON.stringify({ production: { uploads: [descriptor] } }),
          orderItemId,
        ],
      );
      await expect(
        db.transaction((tx) => lockAndLinkBuyerUploads(tx, 2, 7001, orderItemId, [descriptor])),
      ).rejects.toThrow();
      await db.transaction((tx) => lockAndLinkBuyerUploads(tx, 1, 7001, orderItemId, [descriptor]));
      expect(await readOrderOriginal(2, 7001, upload.uploadId)).toBeNull();
      expect(await readOrderOriginal(1, 7002, upload.uploadId)).toBeNull();
      expect(await readOrderOriginal(2, 7001, upload.uploadId, true)).toBeNull();
      expect(await readOrderOriginal(1, 7002, upload.uploadId, true)).toBeNull();
      expect(await readOrderOriginal(1, 7001, upload.uploadId, true)).toEqual({
        bytes: normalized.printBytes,
        mime: "image/png",
      });
      expect(await readOrderOriginal(1, 7001, upload.uploadId)).toEqual({
        bytes: original,
        mime: "image/jpeg",
      });
      expect(await readFrozenBuyerPrint(descriptor, { orderId: 7001, orderItemId })).toEqual(
        normalized.printBytes,
      );
      await expect(
        readFrozenBuyerPrint(descriptor, { orderId: 7002, orderItemId }),
      ).rejects.toThrow();
      await pool.execute("INSERT INTO cart_items(user_id,customization) VALUES(?,?)", [
        1,
        JSON.stringify({ production: { uploads: [{ uploadId: cart.uploadId }] } }),
      ]);
      await pool.execute("UPDATE customization_buyer_uploads SET expires_at='2000-01-01 00:00:00'");
      await cleanupBuyerUploads();
      expect(await readBuyerPreview(1, orphan.uploadId)).toBeNull();
      expect(await readBuyerPreview(1, cart.uploadId)).toEqual(normalized.printBytes);
      expect(await readOrderOriginal(1, 7001, upload.uploadId)).toEqual({
        bytes: original,
        mime: "image/jpeg",
      });
    } finally {
      await closeDatabase();
    }
  },
  30000,
);
