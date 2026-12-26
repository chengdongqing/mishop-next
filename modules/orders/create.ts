import type { Database } from "@/infrastructure/database";
import {
  cartItems,
  products,
  productSkus,
  orders,
  orderEvents,
  orderItems,
  shippingAddresses,
} from "@/lib/schema";
import { and, eq, gte, inArray, sql } from "drizzle-orm";
import { randomInt } from "node:crypto";
import Decimal from "decimal.js";
import {
  CartError,
  matchesCheckout,
  sameSkuAttributeRevision,
  skuAttributeChanged,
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
import { calcOrderSummary } from "./summary";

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
  return database.transaction(async (tx) => {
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
        skuId: cartItems.skuId,
        productId: cartItems.productId,
        quantity: cartItems.quantity,
        lineKey: cartItems.lineKey,
        customization: cartItems.customization,
        attributeRevision: cartItems.attributeRevision,
      })
      .from(cartItems)
      .where(and(eq(cartItems.userId, userId), eq(cartItems.checked, true)))
      .orderBy(cartItems.skuId)
      .for("update");
    if (!selected.length) throw new CartError("待支付商品为空");
    const skus = await tx
      .select({
        id: productSkus.id,
        name: productSkus.name,
        attributes: productSkus.attributes,
        attributeRevision: productSkus.attributeRevision,
        price: productSkus.price,
        pictureUrl: productSkus.pictureUrl,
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
      return { ...item, sku, price: sku.price };
    });
    if (!matchesCheckout(lines, expected))
      throw new CartError("购物车或价格已变化，请返回购物车重新结算");
    const catalog = await tx
      .select({
        id: products.id,
        name: products.name,
        slug: products.slug,
        enabled: products.enabled,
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
    await assertNativePublication(tx, nativeMetaLocked, catalog, lines);
    const productMap = new Map(catalog.map((p) => [p.id, p]));
    const [{ insertId: orderId }] = await tx.insert(orders).values({
      orderNumber: Date.now().toString() + randomInt(10000, 100000),
      userId,
      ...calcOrderSummary(lines),
      recipientName: address.recipientName,
      recipientPhone: address.recipientPhone,
      recipientAddress: [address.city.map((c) => c.name).join(" "), address.address].join(" "),
    });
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
          pictureUrl: sku.pictureUrl,
          price,
          quantity,
          subtotal: new Decimal(price).mul(quantity).toString(),
        };
      }),
    );
    for (const [skuId, quantity] of [...totals].sort(([a], [b]) => a - b)) {
      const [result] = await tx
        .update(productSkus)
        .set({ stocks: sql`${productSkus.stocks} - ${quantity}` })
        .where(and(eq(productSkus.id, skuId), gte(productSkus.stocks, quantity)));
      if (!result.affectedRows) throw new CartError("商品库存不足");
    }
    await tx.insert(orderEvents).values({ orderId, userId });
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
  });
}
