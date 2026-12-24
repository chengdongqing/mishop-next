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
import { CartError, matchesCheckout, quantityError, type CheckoutLine } from "../cart/rules";
import { lockCart } from "../cart/write";
import { calcOrderSummary } from "./summary";

export function placeOrder(
  database: Database,
  userId: number,
  addressId: number,
  expected: CheckoutLine[],
) {
  return database.transaction(async (tx) => {
    await lockCart(tx, userId);
    const [address] = await tx
      .select()
      .from(shippingAddresses)
      .where(and(eq(shippingAddresses.id, addressId), eq(shippingAddresses.userId, userId)));
    if (!address) throw new CartError("收货地址不存在");
    const selected = await tx
      .select({ id: cartItems.id, skuId: cartItems.skuId, quantity: cartItems.quantity })
      .from(cartItems)
      .where(and(eq(cartItems.userId, userId), eq(cartItems.checked, true)))
      .orderBy(cartItems.skuId)
      .for("update");
    if (!selected.length) throw new CartError("待支付商品为空");
    const skus = await tx
      .select({
        id: productSkus.id,
        name: productSkus.name,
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
    const lines = selected.map((item) => {
      const sku = skuMap.get(item.skuId);
      if (!sku) throw new CartError("商品不存在");
      const error = quantityError(item.quantity, sku);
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
      lines.map(({ sku, price, quantity }) => {
        const product = productMap.get(sku.productId);
        if (!product) throw new CartError("商品不存在");
        return {
          orderId,
          productId: product.id,
          productName: product.name,
          productSlug: product.slug,
          skuId: sku.id,
          skuName: sku.name,
          pictureUrl: sku.pictureUrl,
          price,
          quantity,
          subtotal: new Decimal(price).mul(quantity).toString(),
        };
      }),
    );
    for (const { skuId, quantity } of lines) {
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
