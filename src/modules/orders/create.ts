import { resolveVariantMedia } from "@/modules/products/variant-media";
import { publishRealtime } from "@/infrastructure/realtime";
import { linkOrderEffectPreviews } from "@/modules/customization/effect-preview-repository";
import { nativeUnitPrice } from "@/modules/customization/native-fee-snapshot";
import { lockAndLinkBuyerUploads } from "@/modules/customization/buyer-upload-link";
import { buyerUploadDescriptorSchema } from "@/modules/customization/buyer-upload-image";
import type { Database, Transaction } from "@/infrastructure/database";
import {
  cartItems,
  products,
  productSkus,
  orders,
  orderEvents,
  orderItems,
  shippingAddresses,
} from "@/lib/schema";
import { isNull, and, eq, gte, inArray, sql } from "drizzle-orm";
import { randomUUID, createHash } from "node:crypto";
import Decimal from "decimal.js";
import {
  CartError,
  compareCartNewest,
  matchesCheckout,
  sameSkuAttributeRevision,
  skuAttributeChanged,
  skuDeletedIssue,
  quantityError,
  skuQuantities,
  type CheckoutLine,
} from "../cart/rules";
import { assertLineSchema } from "../cart/schema-readiness";
import { snapshotIdentity, validCustomization } from "../cart/customization";
import {
  lockNativePublicationMeta,
  assertNativePublication,
} from "../cart/native-publication-guard";
import { lockCart } from "../cart/write";
import { retryDeadlock } from "@/modules/product-launch/transaction";
import { calcOrderSummary } from "./summary";
import { insertWithOrderNumber } from "./order-number";
import {
  lockFlashQuote,
  reserveFlashQuote,
  persistFlashAllocation,
  type LockedFlash,
} from "@/modules/flash-sale/reservation";
import {
  launchFields,
  preflightLaunch,
  assertLaunchTransaction,
} from "@/modules/product-launch/policy";

export async function placeOrder(
  database: Database,
  userId: number,
  addressId: number,
  expected: CheckoutLine[],
  approvedCustomizations: ReadonlyMap<
    number,
    { lineKey: string; snapshotIdentity: string }
  > = new Map(),
) {
  await Promise.all([
    assertLineSchema(database, "cart_items"),
    assertLineSchema(database, "order_items"),
  ]);
  const admission = await preflightLaunch(
    database,
    userId,
    expected.map((i) => i.skuId),
    "checkout",
  );
  const orderId = await retryDeadlock(() =>
    database.transaction(async (tx) => {
      const nativeMetaLocked = await lockNativePublicationMeta(tx);
      await lockCart(tx, userId);
      const [address] = await tx
        .select()
        .from(shippingAddresses)
        .where(and(eq(shippingAddresses.id, addressId), eq(shippingAddresses.userId, userId)));
      if (!address) throw new CartError("收货地址不存在");
      const selected = await tx
        .select({
          id: cartItems.id,
          createdAt: cartItems.createdAt,
          skuId: cartItems.skuId,
          productId: cartItems.productId,
          quantity: cartItems.quantity,
          lineKey: cartItems.lineKey,
          customization: cartItems.customization,
          attributeRevision: cartItems.attributeRevision,
          flashItemId: cartItems.flashItemId,
          flashUnitPrice: cartItems.flashUnitPrice,
        })
        .from(cartItems)
        .where(and(eq(cartItems.userId, userId), eq(cartItems.checked, true)))
        .for("update");
      // lockCart already serializes all operations for this owner. Avoid
      // sorting huge JSON snapshots in MySQL; downstream SKU locks still
      // use ascending IDs and the line order is deterministic.
      selected.sort((a, b) => a.skuId - b.skuId || a.id - b.id);
      if (!selected.length) throw new CartError("待支付商品为空");
      const skus = await tx
        .select({
          id: productSkus.id,
          deletedAt: productSkus.deletedAt,
          name: productSkus.name,
          attributes: productSkus.attributes,
          attributeRevision: productSkus.attributeRevision,
          price: productSkus.price,
          pictureUrl: productSkus.pictureUrl,
          gallery: productSkus.gallery,
          mediaOverride: productSkus.mediaOverride,
          stocks: productSkus.stocks,
          limits: productSkus.limits,
          productId: productSkus.productId,
        })
        .from(productSkus)
        .where(
          inArray(
            productSkus.id,
            selected.map((i) => i.skuId),
          ),
        )
        .orderBy(productSkus.id)
        .for("update");
      const skuMap = new Map(skus.map((s) => [s.id, s]));
      const totals = skuQuantities(selected);
      const lines = selected.map((item) => {
        const sku = skuMap.get(item.skuId);
        if (!sku || sku.productId !== item.productId) throw new CartError("商品不存在");
        if (sku.deletedAt != null) throw new CartError(skuDeletedIssue);
        if (!sameSkuAttributeRevision(item.attributeRevision, sku.attributeRevision))
          throw new CartError(skuAttributeChanged);
        if (!validCustomization(item.lineKey, item.customization))
          throw new CartError("个性化配置无效，请重新设计");
        if (item.lineKey) {
          const approved = approvedCustomizations.get(item.id);
          if (
            !approved ||
            approved.lineKey !== item.lineKey ||
            approved.snapshotIdentity !== snapshotIdentity(item.customization)
          )
            throw new CartError("个性化商品未通过当前配置校验，请返回购物车");
        }
        const error = quantityError(totals.get(item.skuId) ?? 0, sku);
        if (error) throw new CartError(sku.name + "：" + error);
        if (
          (item.flashItemId === null) !== (item.flashUnitPrice === null) ||
          (item.lineKey && item.flashItemId !== null)
        )
          throw new CartError("购物车或价格已变化，请返回购物车重新结算");
        return {
          ...item,
          sku,
          price: nativeUnitPrice(sku.price, item.customization),
          ordinaryPrice: undefined as string | undefined,
        };
      });
      const catalog = await tx
        .select({
          id: products.id,
          name: products.name,
          slug: products.slug,
          pictureUrl: products.pictureUrl,
          variantMedia: products.variantMedia,
          enabled: products.enabled,
          ...launchFields,
        })
        .from(products)
        .where(
          inArray(
            products.id,
            skus.map((s) => s.productId),
          ),
        )
        .orderBy(products.id)
        .for("share");
      if (catalog.some((product) => !product.enabled))
        throw new CartError("商品已下架，请返回购物车重新结算");
      await assertLaunchTransaction(tx, catalog, admission);
      await assertNativePublication(tx, nativeMetaLocked, catalog, lines);
      const reservations: LockedFlash[] = [];
      // All SKU updates are already locked in ascending order, as in direct flash checkout.
      // Only ordinary lines qualify for promotions. A line without a stored quote receives
      // the active discount; a stored quote must remain valid exactly as shown.
      for (const line of lines) {
        if (line.lineKey) continue;
        const quoted =
          line.flashItemId !== null && line.flashUnitPrice !== null
            ? { flashItemId: line.flashItemId, flashUnitPrice: line.flashUnitPrice }
            : null;
        const quote = await lockFlashQuote(tx, userId, line.sku, line.quantity, quoted, true);
        if (!quote) continue;
        line.flashItemId = quote.flashItemId;
        line.flashUnitPrice = quote.flashUnitPrice;
        line.price = quote.flashUnitPrice;
        line.ordinaryPrice = quote.ordinaryPrice;
        reservations.push(quote);
      }
      if (!matchesCheckout(lines, expected))
        throw new CartError("购物车或价格已变化，请返回购物车重新结算");
      for (const quote of reservations) await reserveFlashQuote(tx, quote);
      // Preserve cart chronology in generated item IDs without changing lock order.
      const orderedLines = [...lines].sort((a, b) => compareCartNewest(b, a));
      const orderId = await persistReservedOrder(tx, userId, address, catalog, orderedLines);
      if (lines.some((line) => line.lineKey)) await linkOrderEffectPreviews(tx, userId, orderId);
      if (
        lines.some(
          (line) =>
            Array.isArray(line.customization?.production?.uploads) &&
            line.customization.production.uploads.length,
        )
      ) {
        const saved = await tx
          .select({ id: orderItems.id, customization: orderItems.customization })
          .from(orderItems)
          .where(eq(orderItems.orderId, orderId));
        for (const row of saved) {
          const uploads = row.customization?.production?.uploads;
          if (Array.isArray(uploads) && uploads.length)
            await lockAndLinkBuyerUploads(
              tx,
              userId,
              orderId,
              row.id,
              uploads.map((value) => buyerUploadDescriptorSchema.parse(value)),
            );
        }
      }
      for (const quote of reservations) {
        const digest = createHash("sha256")
          .update(
            JSON.stringify([
              orderId,
              userId,
              quote.flashItemId,
              quote.quantity,
              quote.flashUnitPrice,
            ]),
          )
          .digest("hex");
        await persistFlashAllocation(tx, userId, orderId, quote, randomUUID(), digest);
      }
      await tx.delete(cartItems).where(
        and(
          eq(cartItems.userId, userId),
          inArray(
            cartItems.id,
            selected.map((i) => i.id),
          ),
        ),
      );
      return orderId;
    }),
  );
  await Promise.all([
    publishRealtime({ topic: "storefront" }),
    publishRealtime({ topic: "overview" }),
  ]);
  return orderId;
}

/** Shared order writer. Caller must hold SKU update lock, validate stock/price, product
 * availability, address ownership and native publication before entering. */
export async function persistReservedOrder(
  tx: Transaction,
  userId: number,
  address: typeof shippingAddresses.$inferSelect,
  catalog: readonly Pick<
    typeof products.$inferSelect,
    "id" | "name" | "slug" | "pictureUrl" | "variantMedia"
  >[],
  lines: readonly {
    sku: Pick<
      typeof productSkus.$inferSelect,
      "id" | "productId" | "name" | "pictureUrl" | "attributes" | "gallery" | "mediaOverride"
    >;
    skuId: number;
    price: string;
    ordinaryPrice?: string;
    quantity: number;
    lineKey?: string | null;
    customization?: typeof orderItems.$inferSelect.customization;
  }[],
) {
  const productMap = new Map(catalog.map((p) => [p.id, p]));
  const [{ insertId: orderId }] = await insertWithOrderNumber((orderNumber) =>
    tx.insert(orders).values({
      orderNumber,
      userId,
      ...calcOrderSummary(lines),
      recipientName: address.recipientName,
      recipientPhone: address.recipientPhone,
      recipientAddress: [address.city.map((c) => c.name).join(" "), address.address].join(" "),
    }),
  );
  await tx.insert(orderItems).values(
    lines.map(({ sku, price, quantity, lineKey, customization }) => {
      const product = productMap.get(sku.productId);
      if (!product) throw new CartError("商品不存在");
      return {
        orderId,
        productId: product.id,
        productName: product.name,
        productSlug: product.slug,
        skuId: sku.id,
        lineKey: lineKey ?? "",
        customization: customization ?? null,
        skuName: sku.name,
        skuAttributes: sku.attributes,
        pictureUrl: resolveVariantMedia(product.variantMedia, sku, product.pictureUrl).pictureUrl,
        price,
        quantity,
        subtotal: new Decimal(price).mul(quantity).toString(),
      };
    }),
  );
  const totals = skuQuantities([...lines]);
  for (const [skuId, quantity] of [...totals].sort(([a], [b]) => a - b)) {
    const [result] = await tx
      .update(productSkus)
      .set({ stocks: sql`${productSkus.stocks} - ${quantity}` })
      .where(
        and(
          eq(productSkus.id, skuId),
          gte(productSkus.stocks, quantity),
          isNull(productSkus.deletedAt),
        ),
      );
    if (!result.affectedRows) throw new CartError("商品库存不足");
  }
  await tx.insert(orderEvents).values({ orderId, userId });
  return orderId;
}
