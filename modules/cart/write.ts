import Decimal from "decimal.js";
import type { Database, Transaction } from "@/infrastructure/database";
import { users, cartItems, productSkus, products } from "@/lib/schema";
import { and, eq, sql } from "drizzle-orm";
import { Result } from "@/lib/result";
import type { CustomizationLine } from "@/types/customization";
import { snapshotIdentity, validCustomization } from "./customization";
import { assertLineSchema } from "./schema-readiness";
import {
  launchFields,
  preflightLaunch,
  assertLaunchTransaction,
} from "@/modules/product-launch/policy";
import { retryDeadlock } from "@/modules/product-launch/transaction";
import { lockFlashQuote } from "../flash-sale/reservation";
import { CartError, quantityError, sameSkuAttributeRevision, skuAttributeChanged } from "./rules";
import { assertNativePublication, lockNativePublicationMeta } from "./native-publication-guard";
import { freezeEffectPreview } from "@/modules/customization/effect-preview-repository";
import type { FrozenEffectPreview } from "@/modules/customization/effect-preview-image";
import { nativeUnitPrice } from "@/modules/customization/native-fee-snapshot";

export async function lockCart(tx: Transaction, userId: number) {
  const [user] = await tx
    .select({ id: users.id })
    .from(users)
    .where(eq(users.id, userId))
    .for("update");
  if (!user) throw new CartError("用户不存在");
}

type CartMutationItem = {
  skuId: number;
  attributeRevision?: number;
  quantity: number;
  checked?: boolean;
  flashItemId?: number | null;
  flashUnitPrice?: string | null;
  trustedCustomization?: CustomizationLine;
  trustedProductId?: number;
  trustedExpectedUnitPrice?: string;
  trustedEffectPreview?: FrozenEffectPreview;
};
export async function writeCart(
  database: Database,
  userId: number,
  items: CartMutationItem[],
  mode: "add" | "sync",
) {
  await assertLineSchema(database, "cart_items");
  const admission = await preflightLaunch(
    database,
    userId,
    items.map((i) => i.skuId),
    "cart",
  );
  return retryDeadlock(() =>
    database.transaction(
      async (tx) => {
        const nativeMetaLocked = items.some((item) => item.trustedCustomization)
          ? await lockNativePublicationMeta(tx)
          : false;
        // 新商品还没有购物车行，用用户行串行化同一用户的首次加购和结算。
        await lockCart(tx, userId);
        for (const item of [...items].sort((a, b) => a.skuId - b.skuId)) {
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
              id: productSkus.id,
              price: productSkus.price,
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
          if (custom && item.trustedProductId !== sku.productId)
            throw new CartError("定制商品规格归属不符");
          const [product] = await tx
            .select({
              id: products.id,
              name: products.name,
              enabled: products.enabled,
              ...launchFields,
            })
            .from(products)
            .where(eq(products.id, sku.productId))
            .for("share");
          if (!product || !product.enabled) throw new CartError("商品已下架");
          await assertLaunchTransaction(tx, [product], admission);
          if (custom) {
            await assertNativePublication(
              tx,
              nativeMetaLocked,
              [product],
              [
                {
                  productId: sku.productId,
                  skuId: sku.id,
                  attributeRevision: sku.attributeRevision,
                  lineKey: key,
                  customization: custom.snapshot,
                },
              ],
            );
            if (
              item.trustedExpectedUnitPrice !== undefined &&
              !new Decimal(nativeUnitPrice(sku.price, custom.snapshot)).eq(
                item.trustedExpectedUnitPrice,
              )
            )
              throw new CartError("定制价格已变化，请重新确认报价");
          }
          const quantity = item.quantity + (mode === "add" ? (existing?.quantity ?? 0) : 0);
          const total =
            quantity +
            existingRows
              .filter((line) => line.id !== existing?.id)
              .reduce((sum, line) => sum + line.quantity, 0);
          const error = quantityError(total, sku);
          if (error) throw new CartError(error);
          if (!!item.flashItemId !== !!item.flashUnitPrice || (custom && item.flashItemId))
            throw new CartError("闪购价格已变化，请重新确认");
          const previous =
            existing?.flashItemId && existing.flashUnitPrice
              ? { flashItemId: existing.flashItemId, flashUnitPrice: existing.flashUnitPrice }
              : null;
          const requested =
            item.flashItemId && item.flashUnitPrice
              ? { flashItemId: item.flashItemId, flashUnitPrice: item.flashUnitPrice }
              : null;
          if (
            previous &&
            requested &&
            (previous.flashItemId !== requested.flashItemId ||
              !new Decimal(previous.flashUnitPrice).eq(requested.flashUnitPrice))
          )
            throw new CartError("闪购价格已变化，请重新确认");
          const quote = custom
            ? null
            : await lockFlashQuote(tx, userId, sku, quantity, previous ?? requested, true);
          if (item.trustedEffectPreview) {
            if (!custom) throw new CartError("个性化配置无效");
            await freezeEffectPreview(
              tx,
              {
                userId,
                productId: sku.productId,
                skuId: sku.id,
                lineKey: key,
                revision: custom.snapshot.designRevision,
              },
              item.trustedEffectPreview,
            );
          }
          const values = {
            flashItemId: quote?.flashItemId ?? null,
            flashUnitPrice: quote?.flashUnitPrice ?? null,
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
      },
      { isolationLevel: "read committed" },
    ),
  );
}

export async function patchCart(
  db: Database,
  userId: number,
  patch: { id: number; quantity?: number; checked?: boolean },
) {
  await assertLineSchema(db, "cart_items");
  const { id, quantity, checked } = patch;
  const [target] =
    quantity === undefined
      ? []
      : await db
          .select({ skuId: cartItems.skuId })
          .from(cartItems)
          .where(and(eq(cartItems.id, id), eq(cartItems.userId, userId)));
  let admission;
  try {
    admission = await preflightLaunch(db, userId, target ? [target.skuId] : [], "cart");
  } catch (e) {
    if (e instanceof CartError) return Result.fail(e.message);
    throw e;
  }
  return db.transaction(async (tx) => {
    await lockCart(tx, userId);
    const condition = and(eq(cartItems.id, id), eq(cartItems.userId, userId));
    const [item] = await tx
      .select({
        skuId: cartItems.skuId,
        attributeRevision: cartItems.attributeRevision,
        lineKey: cartItems.lineKey,
        flashItemId: cartItems.flashItemId,
        flashUnitPrice: cartItems.flashUnitPrice,
      })
      .from(cartItems)
      .where(condition)
      .for("update");
    if (!item) return Result.fail("该购物车商品不存在");
    let displayQuote:
      | {
          flashItemId: number | null;
          flashUnitPrice: string | null;
          ordinaryPrice?: string;
          price: string;
          flashIssue?: string;
        }
      | undefined;
    let quoteFields: { flashItemId?: number | null; flashUnitPrice?: string | null } = {};
    if (quantity !== undefined) {
      const [sku] = await tx
        .select({
          productId: productSkus.productId,
          stocks: productSkus.stocks,
          limits: productSkus.limits,
          attributeRevision: productSkus.attributeRevision,
          id: productSkus.id,
          price: productSkus.price,
        })
        .from(productSkus)
        .where(eq(productSkus.id, item.skuId))
        .for("share");
      if (!sku) return Result.fail("商品不存在");
      const [product] = await tx
        .select({ id: products.id, enabled: products.enabled, ...launchFields })
        .from(products)
        .where(eq(products.id, sku.productId))
        .for("share");
      if (!product) return Result.fail("商品不存在");
      if (!product.enabled) return Result.fail("商品已下架");
      try {
        await assertLaunchTransaction(tx, [product], admission);
      } catch (e) {
        if (e instanceof CartError) return Result.fail(e.message);
        throw e;
      }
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
      if (!item.lineKey) {
        try {
          const quote = await lockFlashQuote(
            tx,
            userId,
            sku,
            quantity,
            item.flashItemId && item.flashUnitPrice
              ? { flashItemId: item.flashItemId, flashUnitPrice: item.flashUnitPrice }
              : null,
            true,
          );
          quoteFields = {
            flashItemId: quote?.flashItemId ?? null,
            flashUnitPrice: quote?.flashUnitPrice ?? null,
          };
          displayQuote = {
            flashItemId: quote?.flashItemId ?? null,
            flashUnitPrice: quote?.flashUnitPrice ?? null,
            ordinaryPrice: quote ? sku.price : undefined,
            price: quote?.flashUnitPrice ?? sku.price,
            flashIssue: undefined,
          };
        } catch (e) {
          if (e instanceof CartError) return Result.fail(e.message);
          throw e;
        }
      }
    }
    await tx
      .update(cartItems)
      .set({ quantity, checked, ...quoteFields })
      .where(condition);
    return Result.ok(displayQuote);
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

/** Buyer explicitly accepts currently displayed terms of one previously bound promotion.
 * No inventory or quota is reserved here. Quote is re-checked under the existing
 * account/cart/SKU lock discipline and client values are comparisons only. */
export async function acceptCartReprice(
  db: Database,
  userId: number,
  input: {
    id: number;
    previousItemId: number;
    previousPrice: string;
    nextItemId: number | null;
    nextPrice: string;
  },
) {
  await assertLineSchema(db, "cart_items");
  const [target] = await db
    .select({ skuId: cartItems.skuId })
    .from(cartItems)
    .where(and(eq(cartItems.id, input.id), eq(cartItems.userId, userId)));
  if (!target) throw new CartError("购物车商品已变化，请刷新后重试");
  const admission = await preflightLaunch(db, userId, [target.skuId], "cart");
  return retryDeadlock(() =>
    db.transaction(async (tx) => {
      await lockCart(tx, userId);
      const [item] = await tx
        .select()
        .from(cartItems)
        .where(and(eq(cartItems.id, input.id), eq(cartItems.userId, userId)))
        .for("update");
      if (
        !item ||
        item.lineKey ||
        item.customization ||
        item.flashItemId !== input.previousItemId ||
        !item.flashUnitPrice ||
        !new Decimal(item.flashUnitPrice).eq(input.previousPrice)
      )
        throw new CartError("闪购价格已变化，请重新确认");
      const [sku] = await tx
        .select({
          id: productSkus.id,
          productId: productSkus.productId,
          price: productSkus.price,
          stocks: productSkus.stocks,
          limits: productSkus.limits,
          attributeRevision: productSkus.attributeRevision,
        })
        .from(productSkus)
        .where(eq(productSkus.id, item.skuId))
        .for("share");
      if (!sku || !sameSkuAttributeRevision(item.attributeRevision, sku.attributeRevision))
        throw new CartError(skuAttributeChanged);
      const [product] = await tx
        .select({ id: products.id, enabled: products.enabled, ...launchFields })
        .from(products)
        .where(eq(products.id, sku.productId))
        .for("share");
      if (!product?.enabled) throw new CartError("商品已下架");
      await assertLaunchTransaction(tx, [product], admission);
      const siblings = await tx
        .select({ quantity: cartItems.quantity })
        .from(cartItems)
        .where(and(eq(cartItems.userId, userId), eq(cartItems.skuId, item.skuId)))
        .for("update");
      const error = quantityError(
        siblings.reduce((sum, line) => sum + line.quantity, 0),
        sku,
      );
      if (error) throw new CartError(error);
      // A new customization publication must not become a regular-purchase line.
      const [customization] = await tx.execute(
        sql`SELECT published_revision FROM product_customization_configs WHERE product_id=${sku.productId} FOR SHARE`,
      );
      if (
        (customization as unknown as { published_revision: number | null }[]).some(
          (row) => row.published_revision != null,
        )
      )
        throw new CartError("该商品需要先完成个性化设计");
      const quote = await lockFlashQuote(tx, userId, sku, item.quantity, null, true);
      const newId = quote?.flashItemId ?? null,
        newPrice = quote?.flashUnitPrice ?? sku.price;
      if (newId !== input.nextItemId || !new Decimal(newPrice).eq(input.nextPrice))
        throw new CartError("闪购价格已变化，请重新确认");
      await tx
        .update(cartItems)
        .set({ flashItemId: newId, flashUnitPrice: quote?.flashUnitPrice ?? null })
        .where(eq(cartItems.id, item.id));
    }),
  );
}
