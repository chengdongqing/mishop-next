import Decimal from "decimal.js";
import type { Database, Transaction } from "@/infrastructure/database";
import { users, cartItems, productSkus, products } from "@/lib/schema";
import { and, eq, sql } from "drizzle-orm";
import { Result } from "@/lib/result";
import type { CustomizationLine } from "@/types/customization";
import type { CartDisplayQuote } from "@/types/product";
import { snapshotIdentity, validCustomization } from "./customization";
import { assertLineSchema } from "./schema-readiness";
import {
  launchFields,
  preflightLaunch,
  assertLaunchTransaction,
} from "@/modules/product-launch/policy";
import { retryDeadlock } from "@/modules/product-launch/transaction";
import { lockFlashQuote } from "../flash-sale/reservation";
import {
  CartError,
  quantityError,
  sameSkuAttributeRevision,
  skuAttributeChanged,
  skuDeletedIssue,
} from "./rules";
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
  /** Internal guest resolver only: owner proof checked against the claimed cookie. */
  trustedGuestTransfer?: readonly string[];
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
        // A guest merge sends its original oldest-first order. New IDs must
        // follow that order; existing rows retain their original ID/createdAt.
        // The same-account mutex above serializes cart changes and the outer
        // retry handles any cross-account lock deadlock.
        const ordered = mode === "sync" ? items : [...items].sort((a, b) => a.skuId - b.skuId);
        for (const item of ordered) {
          const custom = item.trustedCustomization;
          const key = custom?.lineKey ?? "";
          if (
            !validCustomization(key, custom?.snapshot) ||
            (custom && (!key || (mode !== "add" && !item.trustedGuestTransfer))) ||
            (item.trustedGuestTransfer && (!custom || mode !== "sync"))
          )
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
              deletedAt: productSkus.deletedAt,
            })
            .from(productSkus)
            .where(eq(productSkus.id, item.skuId))
            .for("share");
          if (!sku) throw new CartError("商品不存在");
          if (sku.deletedAt != null) {
            // Sign-in merge is an import of a historical display-only ordinary
            // row, not an add-to-cart or purchase. Never reserve stock or pass
            // a client price/customization through this path.
            if (mode !== "sync" || custom || item.trustedGuestTransfer)
              throw new CartError(skuDeletedIssue);
            const archive = {
              quantity: Math.max(existing?.quantity ?? 0, item.quantity),
              checked: false,
            };
            if (existing)
              await tx.update(cartItems).set(archive).where(eq(cartItems.id, existing.id));
            else
              await tx.insert(cartItems).values({
                ...archive,
                userId,
                productId: sku.productId,
                skuId: sku.id,
                attributeRevision: sku.attributeRevision ?? 1,
                lineKey: "",
                customization: null,
                flashItemId: null,
                flashUnitPrice: null,
              });
            continue;
          }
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
          // Guest retries are idempotent and cannot discard an identical line
          // that already existed in the signed-in user's cart.
          const quantity = item.trustedGuestTransfer
            ? Math.max(existing?.quantity ?? 0, item.quantity)
            : item.quantity + (mode === "add" ? (existing?.quantity ?? 0) : 0);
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
          if (item.trustedGuestTransfer?.length) {
            const ids = item.trustedGuestTransfer;
            if (
              ids.length > 10 ||
              new Set(ids).size !== ids.length ||
              ids.some((id) => !/^[a-f0-9]{32}$/.test(id))
            )
              throw new CartError("上传图片未通过校验，请重新上传");
            const values = sql.join(
              ids.map((id) => sql`${id}`),
              sql`,`,
            );
            // Retain the existing print IDs/digests. Transfer only the exact
            // validated guest media under this account cart's transaction.
            // A concurrent claimant must never move media away from another user.
            const [rows] = await tx.execute(sql`SELECT upload_id FROM customization_buyer_uploads
              WHERE upload_id IN (${values}) AND product_id=${sku.productId}
              AND sku_id=${sku.id} AND design_revision=${custom!.snapshot.designRevision}
              AND (user_id=${userId} OR (user_id=0 AND expires_at>UTC_TIMESTAMP(3))) FOR UPDATE`);
            if (!Array.isArray(rows) || rows.length !== ids.length)
              throw new CartError("上传图片未通过校验，请重新上传");
            await tx.execute(sql`UPDATE customization_buyer_uploads SET user_id=${userId},
              expires_at=UTC_TIMESTAMP(3)+INTERVAL 1 DAY WHERE user_id=0 AND upload_id IN (${values})`);
          }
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
    if (checked === true && quantity === undefined) {
      const [sku] = await tx
        .select({ deletedAt: productSkus.deletedAt })
        .from(productSkus)
        .where(eq(productSkus.id, item.skuId))
        .for("share");
      if (sku?.deletedAt != null) return Result.fail(skuDeletedIssue);
    }
    let displayQuote: CartDisplayQuote | undefined;
    let quoteFields: { flashItemId?: number | null; flashUnitPrice?: string | null } = {};
    if (quantity !== undefined) {
      const [sku] = await tx
        .select({
          productId: productSkus.productId,
          stocks: productSkus.stocks,
          limits: productSkus.limits,
          attributeRevision: productSkus.attributeRevision,
          deletedAt: productSkus.deletedAt,
          id: productSkus.id,
          price: productSkus.price,
        })
        .from(productSkus)
        .where(eq(productSkus.id, item.skuId))
        .for("share");
      if (!sku) return Result.fail("商品不存在");
      if (sku.deletedAt != null) return Result.fail(skuDeletedIssue);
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
  await db
    .update(cartItems)
    .set({ checked })
    .where(
      and(
        eq(cartItems.userId, userId),
        checked
          ? sql`EXISTS (SELECT 1 FROM product_skus s WHERE s.id=${cartItems.skuId} AND s.deleted_at IS NULL)`
          : undefined,
      ),
    );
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
          deletedAt: productSkus.deletedAt,
        })
        .from(productSkus)
        .where(eq(productSkus.id, item.skuId))
        .for("share");
      if (sku?.deletedAt != null) throw new CartError(skuDeletedIssue);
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
