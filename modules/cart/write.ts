import type { Database, Transaction } from "@/infrastructure/database";
import { users, cartItems, productSkus, products } from "@/lib/schema";
import { and, eq } from "drizzle-orm";
import { Result } from "@/lib/result";
import type { CustomizationLine } from "@/types/customization";
import { snapshotIdentity, validCustomization } from "./customization";
import { assertLineSchema } from "./schema-readiness";
import { CartError, quantityError, sameSkuAttributeRevision, skuAttributeChanged } from "./rules";

export async function lockCart(tx: Transaction, userId: number) {
  const [user] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user) throw new CartError("用户不存在");
}

type Item = {
  skuId: number;
  attributeRevision?: number;
  quantity: number;
  checked?: boolean;
  trustedCustomization?: CustomizationLine;
  trustedProductId?: number;
};
export async function writeCart(
  database: Database,
  userId: number,
  items: Item[],
  mode: "add" | "sync",
) {
  await assertLineSchema(database, "cart_items");
  return database.transaction(async (tx) => {
    // 新商品还没有购物车行，用用户行串行化同一用户的首次加购和结算。
    await lockCart(tx, userId);
    for (const item of items) {
      const custom = item.trustedCustomization;
      const key = custom?.lineKey ?? "";
      if (!validCustomization(key, custom?.snapshot) || (custom && (!key || mode !== "add")))
        throw new CartError("个性化配置无效");
      const existingRows = await tx
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.userId, userId), eq(cartItems.skuId, item.skuId)))
        .for("update");
      const existing = existingRows.find((line) => (line.lineKey ?? "") === key);
      if (
        existing &&
        snapshotIdentity(existing.customization) !== snapshotIdentity(custom?.snapshot)
      )
        throw new CartError("个性化配置已变化，请重新设计");
      const [sku] = await tx
        .select({
          productId: productSkus.productId,
          stocks: productSkus.stocks,
          limits: productSkus.limits,
          attributeRevision: productSkus.attributeRevision,
        })
        .from(productSkus)
        .where(eq(productSkus.id, item.skuId))
        .for("share");
      if (!sku) throw new CartError("商品不存在");
      if (
        !sameSkuAttributeRevision(item.attributeRevision, sku.attributeRevision) ||
        existingRows.some(
          (line) => !sameSkuAttributeRevision(line.attributeRevision, sku.attributeRevision),
        )
      )
        throw new CartError(skuAttributeChanged);
      if (custom) {
        if (item.trustedProductId !== sku.productId) throw new CartError("定制商品规格归属不符");
        const [product] = await tx
          .select({ enabled: products.enabled })
          .from(products)
          .where(eq(products.id, sku.productId))
          .for("share");
        if (!product?.enabled) throw new CartError("商品已下架");
      }
      const quantity = item.quantity + (mode === "add" ? (existing?.quantity ?? 0) : 0);
      const total =
        quantity +
        existingRows
          .filter((line) => line.id !== existing?.id)
          .reduce((sum, line) => sum + line.quantity, 0);
      const error = quantityError(total, sku);
      if (error) throw new CartError(error);
      const values = {
        productId: sku.productId,
        quantity,
        checked: mode === "sync" ? item.checked : undefined,
      };
      if (existing) await tx.update(cartItems).set(values).where(eq(cartItems.id, existing.id));
      else
        await tx.insert(cartItems).values({
          ...values,
          skuId: item.skuId,
          userId,
          attributeRevision: sku.attributeRevision ?? 1,
          lineKey: key,
          customization: custom?.snapshot ?? null,
        });
    }
  });
}

export async function patchCart(
  db: Database,
  userId: number,
  patch: { id: number; quantity?: number; checked?: boolean },
) {
  await assertLineSchema(db, "cart_items");
  const { id, quantity, checked } = patch;
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const condition = and(eq(cartItems.id, id), eq(cartItems.userId, userId));
    const [item] = await tx
      .select({ skuId: cartItems.skuId, attributeRevision: cartItems.attributeRevision })
      .from(cartItems)
      .where(condition)
      .for("update");
    if (!item) return Result.fail("该购物车商品不存在");
    if (quantity !== undefined) {
      const sku = await tx.query.productSkus.findFirst({
        columns: { stocks: true, limits: true, attributeRevision: true },
        where: eq(productSkus.id, item.skuId),
      });
      if (!sku) return Result.fail("商品不存在");
      if (!sameSkuAttributeRevision(item.attributeRevision, sku.attributeRevision))
        return Result.fail(skuAttributeChanged);
      const siblings = await tx
        .select({ id: cartItems.id, quantity: cartItems.quantity })
        .from(cartItems)
        .where(and(eq(cartItems.userId, userId), eq(cartItems.skuId, item.skuId)))
        .for("update");
      const total =
        quantity +
        siblings.filter((line) => line.id !== id).reduce((sum, line) => sum + line.quantity, 0);
      const error = quantityError(total, sku);
      if (error) return Result.fail(error);
    }
    await tx.update(cartItems).set({ quantity, checked }).where(condition);
    return Result.ok();
  });
}

export async function checkCart(db: Database, userId: number, checked: boolean) {
  await assertLineSchema(db, "cart_items");
  await db.update(cartItems).set({ checked }).where(eq(cartItems.userId, userId));
}

export async function deleteCartItems(db: Database, userId: number, target: number | "selected") {
  await assertLineSchema(db, "cart_items");
  const filter = target === "selected" ? eq(cartItems.checked, true) : eq(cartItems.id, target);
  await db.delete(cartItems).where(and(eq(cartItems.userId, userId), filter));
}
