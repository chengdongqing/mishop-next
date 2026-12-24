"use server";
import { requireUserId } from "@/modules/auth/session";

import { getDatabase } from "@/infrastructure/database";
import { Result } from "@/lib/result";
import type { cartItems } from "@/lib/schema";
import { readCart, readCheckout } from "@/modules/cart/read";
import { CartCheckout } from "@/types/cart";
import { CartProduct } from "@/types/product";
import { CartError, cartInput, cartPatch, positiveId } from "@/modules/cart/rules";
import { writeCart, patchCart, checkCart, deleteCartItems } from "@/modules/cart/write";
import { redirect } from "next/navigation";
import { z } from "zod";
import { recordCartAddition } from "@/modules/analytics/behavior";

export async function addToCart(product: Omit<typeof cartItems.$inferInsert, "userId">) {
  const userId = await requireUserId();
  const parsed = cartInput.safeParse({
    ...product,
    quantity: product?.quantity === undefined ? 1 : product.quantity,
  });
  if (!parsed.success) return Result.fail("商品或数量无效");
  try {
    await writeCart(getDatabase(), userId, [parsed.data], "add");
    await recordCartAddition(userId, parsed.data.skuId, parsed.data.quantity);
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
  return patchCart(getDatabase(), userId, parsed.data);
}

export async function modifyAllChecked(checked: boolean) {
  const userId = await requireUserId();
  await checkCart(getDatabase(), userId, z.boolean().parse(checked));
}

export async function findCartItems(): Promise<CartProduct[]> {
  const userId = await requireUserId();
  return readCart(getDatabase(), userId);
}

export async function removeFromCart(id: number) {
  const userId = await requireUserId();
  await deleteCartItems(getDatabase(), userId, positiveId.parse(id));
}

export async function removeSelected() {
  const userId = await requireUserId();
  await deleteCartItems(getDatabase(), userId, "selected");
}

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

  const checkout = await readCheckout(getDatabase(), userId);
  if (!checkout) redirect("/cart?checkout=changed");
  return checkout;
}
