import { expect, it, vi } from "vite-plus/test";
import { writeFile } from "node:fs/promises";
import sharp from "sharp";
import { validateRichNativeSelection } from "@/modules/customization/native-preview-rich";
import type { RowDataPacket } from "mysql2/promise";
import { getDatabase, closeDatabase } from "@/infrastructure/database";
import { getRedis, closeRedis } from "@/infrastructure/redis";
import { nativeCheckoutTestConfig } from "@/modules/customization/checkout-mode";
import { acquireBuyerUploadLease } from "@/modules/customization/buyer-upload-admission";
import {
  writeCustomizationDraft,
  writeNativePreviewPublication,
} from "@/modules/customization/product-binding";
import { addGuestNativeCustomizedToCart } from "@/services/guest-customization-cart";
import { POST as uploadBuyerPhoto } from "@/app/api/customization/buyer-uploads/route";
import { findCartItems, syncCart } from "@/services/cart";
import { GET as readGuestEffect } from "@/app/api/customization/guest-effect-previews/[id]/route";
import { GET as readBuyerPhoto } from "@/app/api/customization/buyer-uploads/[id]/preview/route";

const state = vi.hoisted(() => ({
  user: null as number | null,
  cookies: new Map<string, string>(),
}));
vi.mock("server-only", () => ({}));
vi.mock("@/modules/auth/session", () => ({
  currentUserId: async () => state.user,
  requireUserId: async () => {
    if (!state.user) throw Error("Login required");
    return state.user;
  },
}));
vi.mock("next/headers", () => ({
  headers: async () => new Headers(),
  cookies: async () => ({
    get: (key: string) => (state.cookies.has(key) ? { value: state.cookies.get(key) } : undefined),
    set: (key: string, value: string) => {
      state.cookies.set(key, value);
    },
  }),
}));

it.skipIf(process.env.MISHOP_GUEST_CUSTOM_CART_FIXTURE !== "1")(
  "guest native upload and add-to-cart action, isolated preview, authenticated merge, replay and cross-account denial",
  async () => {
    const config = nativeCheckoutTestConfig();
    const redisUrl = new URL(process.env.REDIS_URL ?? "");
    if (
      !config ||
      process.env.DATABASE_URL !== process.env.EMPTY_CHECKOUT_DATABASE_URL ||
      redisUrl.hostname !== "127.0.0.1" ||
      !redisUrl.port ||
      redisUrl.port === "6379"
    )
      throw Error("Requires isolated guest cart fixture");
    const db = getDatabase();
    const pool = db.$client;
    try {
      const [fixture] = await pool.query<RowDataPacket[]>("SELECT slug FROM products WHERE id=100");
      expect(fixture[0]?.slug).toBe("native-fixture");
      // Explicit fixture-only adaptation of the synthetic dog clipart layer to a buyer upload.
      const [designs] = await pool.query<RowDataPacket[]>(
        "SELECT payload FROM customization_records WHERE collection='custom_template' AND id=910003",
      );
      const document =
        typeof designs[0].payload === "string"
          ? JSON.parse(designs[0].payload)
          : designs[0].payload;
      const image = document.templates[0].layers.find(
        (layer: { type: string }) => layer.type === "image",
      );
      image.property.individuation_image.option = 3;
      image.property.imageUpload = { type: 1, requiredOn: true };
      await pool.execute(
        "UPDATE customization_records SET payload=? WHERE collection='custom_template' AND id=910003",
        [JSON.stringify(document)],
      );
      const next = await writeCustomizationDraft(pool, 1, {
        productId: 100,
        revision: 0,
        artworkIds: [910003],
      });
      await writeNativePreviewPublication(pool, 1, 100, next, true);
      const [rows] = await pool.query<RowDataPacket[]>(
        "SELECT revision,published_preview FROM product_customization_configs WHERE product_id=100",
      );
      const snapshot =
        typeof rows[0].published_preview === "string"
          ? JSON.parse(rows[0].published_preview)
          : rows[0].published_preview;
      await writeFile(
        config.profileFile,
        JSON.stringify({
          v: 1,
          productId: 100,
          designRevision: snapshot.digest,
          regions: [{ printAreaId: 910003, widthMm: (400 * 25.4) / 300, heightMm: 25.4, dpi: 300 }],
        }),
        { flag: "wx", mode: 0o600 },
      );
      const bytes = await sharp({
        create: { width: 512, height: 512, channels: 3, background: "#ff8739" },
      })
        .png()
        .toBuffer();
      const form = new FormData();
      for (const [name, value] of Object.entries({
        productId: 100,
        skuId: 1000,
        revision: rows[0].revision,
        designRevision: snapshot.digest,
        artworkId: 910003,
        templateId: 1,
        layerId: 3,
      }))
        form.set(name, String(value));
      form.set("file", new File([new Uint8Array(bytes)], "fixture.png", { type: "image/png" }));
      const response = await uploadBuyerPhoto(
        new Request(config.origin + "/api/customization/buyer-uploads", {
          method: "POST",
          body: form,
        }),
      );
      expect(response.status).toBe(200);
      const upload = await response.json();
      expect(state.cookies.has("mishop-guest-customization")).toBe(true);
      expect(upload.ok).toBe(true);
      if (!upload.ok) throw Error(upload.error);
      const id = upload.data.uploadId;
      const photo = () =>
        readBuyerPhoto(new Request(config.origin), { params: Promise.resolve({ id }) });
      expect((await photo()).status).toBe(200);
      const preview = new FormData();
      preview.set("effect", new File([new Uint8Array(bytes)], "effect.png", { type: "image/png" }));
      const request = {
        productId: 100,
        skuId: 1000,
        attributeRevision: 1,
        revision: snapshot.digest,
        quantity: 2,
        expectedUnitPrice: "9.90",
        selection: {
          version: 1,
          campaignId: 100,
          podProductId: 100,
          designRevision: snapshot.digest,
          designs: [
            {
              artworkId: 910003,
              templateId: 1,
              answers: [
                { layerId: 2, layerType: "option", value: { id: 101 } },
                { layerId: 3, layerType: "image", value: { uploadId: id } },
              ],
            },
          ],
        },
      };
      validateRichNativeSelection(snapshot, request.selection);
      const add = await addGuestNativeCustomizedToCart(request, preview);
      if (!add.ok) throw Error(add.error);
      expect(add.ok).toBe(true);
      const line = add.data;
      expect(line).toMatchObject({
        quantity: 2,
        guestCustomization: true,
        price: "9.90",
        customizationPhotoIds: [id],
      });
      expect(line.customization?.production).toBeUndefined();
      const effect = () =>
        readGuestEffect(new Request(config.origin), {
          params: Promise.resolve({ id: line.lineKey! }),
        });
      expect((await effect()).status).toBe(200);
      const [pre] = await pool.query<RowDataPacket[]>("SELECT COUNT(*) n FROM cart_items");
      expect(Number(pre[0].n)).toBe(0);
      const ownerCookies = new Map(state.cookies);
      state.cookies.clear();
      expect((await photo()).status).toBe(404);
      expect((await effect()).status).toBe(404);
      // A forged guest display cannot be merged without the original visitor's cookie.
      state.user = 1;
      await expect(syncCart([line])).rejects.toThrow("过期");
      for (const [key, value] of ownerCookies) state.cookies.set(key, value);
      // Unchanged guest media cannot be claimed when the current quote/stock has changed.
      await pool.execute("UPDATE product_skus SET price=10.90 WHERE id=1000");
      await expect(syncCart([line])).rejects.toThrow("定制价格已变化");
      await pool.execute("UPDATE product_skus SET price=9.90 WHERE id=1000");
      await expect(syncCart([{ ...line, quantity: 9 }])).rejects.toThrow("库存不足");
      const [beforeMerge] = await pool.execute<RowDataPacket[]>(
        "SELECT user_id FROM customization_buyer_uploads WHERE upload_id=?",
        [id],
      );
      expect(beforeMerge[0].user_id).toBe(0);
      // Browser display amount is never used as the trusted quote.
      await syncCart([{ ...line, price: "0.01" }]);
      await syncCart([line]); // retry is idempotent, does not double quantity
      const [cart] = await pool.query<RowDataPacket[]>(
        "SELECT user_id,sku_id,quantity,line_key,customization FROM cart_items",
      );
      expect(cart).toHaveLength(1);
      expect(cart[0]).toMatchObject({ user_id: 1, quantity: 2, line_key: line.lineKey });
      expect(
        (typeof cart[0].customization === "string"
          ? JSON.parse(cart[0].customization)
          : cart[0].customization
        ).production.kind,
      ).toBe("mishop.native-checkout");
      const [media] = await pool.execute<RowDataPacket[]>(
        "SELECT user_id FROM customization_buyer_uploads WHERE upload_id=?",
        [id],
      );
      expect(media[0].user_id).toBe(1);
      expect((await findCartItems())[0]).toMatchObject({ price: "9.90", quantity: 2 });
      expect((await photo()).status).toBe(200);
      expect((await effect()).status).toBe(404);
      state.user = 2;
      await expect(syncCart([line])).rejects.toThrow("过期");
      expect((await photo()).status).toBe(404);
      expect(await getRedis().ping()).toBe("PONG");
      const releases = await Promise.all(
        Array.from({ length: 4 }, () => acquireBuyerUploadLease()),
      );
      expect(releases.every(Boolean)).toBe(true);
      try {
        expect(await acquireBuyerUploadLease()).toBeNull();
      } finally {
        await Promise.all(releases.map((release) => release?.()));
      }
      const unlocked = await acquireBuyerUploadLease();
      expect(unlocked).not.toBeNull();
      await unlocked?.();
      const oversized = await uploadBuyerPhoto(
        new Request(config.origin, {
          method: "POST",
          headers: {
            "Content-Type": "multipart/form-data; boundary=synthetic",
            "Content-Length": String(10 * 1024 * 1024),
          },
          body: "synthetic",
        }),
      );
      expect(oversized.status).toBe(413);
    } finally {
      await closeDatabase();
      closeRedis();
      state.cookies.clear();
      state.user = null;
    }
  },
  120000,
);
