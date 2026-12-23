"use server";
import { requireUserId } from "@/modules/auth/session";

import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import { cartItems, productSkus } from "@/lib/schema";

import { calcOrderSummary } from "@/modules/orders/summary";
import { CartCheckout } from "@/types/cart";
import { CartProduct } from "@/types/product";
import Decimal from "decimal.js";
import { and, eq } from "drizzle-orm";
import { CartError, cartInput, cartPatch, quantityError } from "@/modules/cart/rules";
import { writeCart, lockCart } from "@/modules/cart/write";
import { pick } from "lodash";
import { redirect } from "next/navigation";
import { z } from "zod";

export async function addToCart(product: Omit<typeof cartItems.$inferInsert, "userId">) {
  const userId = await requireUserId();
  const parsed = cartInput.safeParse({
    ...product,
    quantity: product?.quantity === undefined ? 1 : product.quantity,
  });
  if (!parsed.success) return Result.fail("商品或数量无效");
  try {
    await writeCart(getDatabase(), userId, [parsed.data], "add");
    return Result.ok();
  } catch (error) {
    if (error instanceof CartError) return Result.fail(error.message);
    throw error;
  }
}

export async function modifyCartItem(product: {
  id: number;
  quantity?: number;
  checked?: boolean;
}) {
  const userId = await requireUserId();
  const parsed = cartPatch.safeParse(product);
  if (!parsed.success) return Result.fail("购物车参数无效");
  const { id, quantity, checked } = parsed.data;
  return getDatabase().transaction(async (tx) => {
    await lockCart(tx, userId);
    const condition = and(eq(cartItems.id, id), eq(cartItems.userId, userId));
    const [item] = await tx
      .select({ skuId: cartItems.skuId })
      .from(cartItems)
      .where(condition)
      .for("update");
    if (!item) return Result.fail("该购物车商品不存在");
    if (quantity !== undefined) {
      const sku = await tx.query.productSkus.findFirst({ where: eq(productSkus.id, item.skuId) });
      if (!sku) return Result.fail("商品不存在");
      const error = quantityError(quantity, sku);
      if (error) return Result.fail(error);
    }
    await tx.update(cartItems).set({ quantity, checked }).where(condition);
    return Result.ok();
  });
}

export async function modifyAllChecked(checked: boolean) {
  z.boolean().parse(checked);
  const userId = await requireUserId();

  await getDatabase()
    .update(cartItems)
    .set({
      checked,
    })
    .where(eq(cartItems.userId, userId));
}

/**
 * 获取购物车商品
 */
export async function findCartItems(): Promise<CartProduct[]> {
  const userId = await requireUserId();

  const items = await getDatabase().query.cartItems.findMany({
    with: {
      sku: true,
      product: {
        columns: {
          id: true,
          name: true,
          slug: true,
        },
      },
    },
    where: eq(cartItems.userId, userId),
  });

  return items.map(({ product, sku, ...item }) => ({
    id: item.id,
    productId: item.productId,
    productSlug: product.slug,
    productName: product.name,
    fullName: [product.name, sku.name].join(" "),
    skuId: item.skuId,
    skuName: sku.name,
    pictureUrl: sku.pictureUrl,
    price: sku.price,
    quantity: item.quantity,
    checked: item.checked,
    limits: sku.limits,
  }));
}

/**
 * 从购物车移除商品
 */
export async function removeFromCart(id: number) {
  const userId = await requireUserId();

  await getDatabase()
    .delete(cartItems)
    .where(and(eq(cartItems.id, id), eq(cartItems.userId, userId)));
}

/**
 * 删除已选商品
 */
export async function removeSelected() {
  const userId = await requireUserId();

  await getDatabase()
    .delete(cartItems)
    .where(and(eq(cartItems.userId, userId), eq(cartItems.checked, true)));
}

/**
 * 将购物车从本地缓存同步到数据库
 */
export async function syncCart(products: CartProduct[]) {
  const userId = await requireUserId();

  const items = z.array(cartInput).parse(products);
  if (items.length) await writeCart(getDatabase(), userId, items, "sync");
}

/**
 * 购物车结算
 */
export async function getCheckoutData(): Promise<CartCheckout> {
  const userId = await requireUserId();

  // 待结算商品
  const items = await getDatabase().query.cartItems.findMany({
    with: {
      sku: true,
      product: {
        columns: {
          name: true,
          slug: true,
        },
      },
    },
    where: and(eq(cartItems.userId, userId), eq(cartItems.checked, true)),
  });
  if (
    !items.length ||
    items.some(
      (item) =>
        !item.sku ||
        !item.product ||
        item.productId !== item.sku.productId ||
        quantityError(item.quantity, item.sku),
    )
  )
    redirect("/cart?checkout=changed");
  const products: CartProduct[] = items.map(({ sku, product, ...item }) => ({
    ...pick(item, ["id", "productId", "skuId", "quantity", "checked"]),
    productName: product.name,
    productSlug: product.slug,
    skuName: sku.name,
    fullName: [product.name, sku.name].join(" "),
    pictureUrl: sku.pictureUrl,
    price: sku.price,
    subtotal: new Decimal(sku.price).mul(item.quantity).toString(),
  }));

  // 计算订单汇总信息
  const summary = calcOrderSummary(products);

  return {
    products,
    summary,
  };
}
