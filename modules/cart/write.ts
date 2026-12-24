import type { Database, Transaction } from "@/infrastructure/database";
import { users, cartItems, productSkus } from "@/lib/schema";
import { and, eq } from "drizzle-orm";
import { Result } from "@/lib/result";
import { CartError, quantityError } from "./rules";

export async function lockCart(tx: Transaction, userId: number) {
  const [user] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user) throw new CartError("用户不存在");
}

type Item = { skuId: number; quantity: number; checked?: boolean };
export function writeCart(database: Database, userId: number, items: Item[], mode: "add" | "sync") {
  return database.transaction(async (tx) => {
    // 新商品还没有购物车行，用用户行串行化同一用户的首次加购和结算。
    await lockCart(tx, userId);
    for (const item of items) {
      const [existing] = await tx
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.userId, userId), eq(cartItems.skuId, item.skuId)))
        .for("update");
      const [sku] = await tx
        .select({
          productId: productSkus.productId,
          stocks: productSkus.stocks,
          limits: productSkus.limits,
        })
        .from(productSkus)
        .where(eq(productSkus.id, item.skuId));
      if (!sku) throw new CartError("商品不存在");
      const quantity = item.quantity + (mode === "add" ? (existing?.quantity ?? 0) : 0);
      const error = quantityError(quantity, sku);
      if (error) throw new CartError(error);
      const values = {
        productId: sku.productId,
        quantity,
        checked: mode === "sync" ? item.checked : undefined,
      };
      if (existing) await tx.update(cartItems).set(values).where(eq(cartItems.id, existing.id));
      else await tx.insert(cartItems).values({ ...values, skuId: item.skuId, userId });
    }
  });
}

export async function patchCart(
  db: Database,
  userId: number,
  patch: { id: number; quantity?: number; checked?: boolean },
) {
  const { id, quantity, checked } = patch;
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const condition = and(eq(cartItems.id, id), eq(cartItems.userId, userId));
    const [item] = await tx
      .select({ skuId: cartItems.skuId })
      .from(cartItems)
      .where(condition)
      .for("update");
    if (!item) return Result.fail("该购物车商品不存在");
    if (quantity !== undefined) {
      const sku = await tx.query.productSkus.findFirst({
        columns: { stocks: true, limits: true },
        where: eq(productSkus.id, item.skuId),
      });
      if (!sku) return Result.fail("商品不存在");
      const error = quantityError(quantity, sku);
      if (error) return Result.fail(error);
    }
    await tx.update(cartItems).set({ quantity, checked }).where(condition);
    return Result.ok();
  });
}

export async function checkCart(db: Database, userId: number, checked: boolean) {
  await db.update(cartItems).set({ checked }).where(eq(cartItems.userId, userId));
}

export async function deleteCartItems(db: Database, userId: number, target: number | "selected") {
  const filter = target === "selected" ? eq(cartItems.checked, true) : eq(cartItems.id, target);
  await db.delete(cartItems).where(and(eq(cartItems.userId, userId), filter));
}
