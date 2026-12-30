import { resolveVariantMedia } from "@/modules/products/variant-media";
import type { Database } from "@/infrastructure/database";
import { cartItems, products, productSkus } from "@/lib/schema";
import { and, eq, isNull, sql } from "drizzle-orm";
import Decimal from "decimal.js";
import type { CartCheckout } from "@/types/cart";
import type { CartProduct } from "@/types/product";
import { assertLineSchema } from "./schema-readiness";
import { nativeUnitPrice, nativeFeePerUnit } from "@/modules/customization/native-fee-snapshot";
import { validCustomization } from "./customization";
import {
  quantityError,
  skuQuantities,
  sameSkuAttributeRevision,
  skuAttributeChanged,
  skuDeletedIssue,
} from "./rules";
import { quoteCartProducts } from "../flash-sale/cart-quote";
import { calcOrderSummary } from "../orders/summary";
import { checkoutRowIssue, type CheckoutIssue, type CheckoutRead } from "./checkout-feedback";
import { cartIssue } from "./state";

// 保留缺失的关联行，以免结算时静默漏掉已勾选商品。
async function readOwnedCartRows(db: Database, userId: number, selectedOnly: boolean) {
  await assertLineSchema(db, "cart_items");
  // MySQL filesort buffers full JSON projections; a single frozen native
  // customization can exceed the common 256 KiB sort buffer. Fetch only
  // this owner’s rows; sort in JS without making MySQL sort large JSON.
  const result = await db
    .select({
      id: cartItems.id,
      createdAt: cartItems.createdAt,
      originalSkuId: cartItems.skuId,
      quantity: cartItems.quantity,
      checked: cartItems.checked,
      lineKey: cartItems.lineKey,
      customization: cartItems.customization,
      attributeRevision: cartItems.attributeRevision,
      flashItemId: cartItems.flashItemId,
      flashUnitPrice: cartItems.flashUnitPrice,
      product: {
        id: products.id,
        name: products.name,
        slug: products.slug,
        pictureUrl: products.pictureUrl,
        variantMedia: products.variantMedia,
        enabled: products.enabled,
        launchBlocked: sql<number>`CASE WHEN ${products.launchStatus}='paused' OR (${products.launchStatus}='scheduled' AND (${products.launchStartsAt} IS NULL OR ${products.launchStartsAt}>UTC_TIMESTAMP(3))) THEN 1 ELSE 0 END`,
      },
      sku: {
        id: productSkus.id,
        deletedAt: productSkus.deletedAt,
        productId: productSkus.productId,
        name: productSkus.name,
        pictureUrl: productSkus.pictureUrl,
        gallery: productSkus.gallery,
        attributes: productSkus.attributes,
        mediaOverride: productSkus.mediaOverride,
        price: productSkus.price,
        limits: productSkus.limits,
        stocks: productSkus.stocks,
        attributeRevision: productSkus.attributeRevision,
      },
    })
    .from(cartItems)
    .leftJoin(products, eq(products.id, cartItems.productId))
    .leftJoin(productSkus, eq(productSkus.id, cartItems.skuId))
    .where(
      and(eq(cartItems.userId, userId), selectedOnly ? eq(cartItems.checked, true) : undefined),
    );
  return result.sort((a, b) =>
    selectedOnly
      ? a.id - b.id
      : (b.createdAt?.getTime() ?? 0) - (a.createdAt?.getTime() ?? 0) || b.id - a.id,
  );
}
function projectCartProduct(
  {
    product,
    sku,
    originalSkuId: _originalSkuId,
    createdAt: _createdAt,
    ...line
  }: Awaited<ReturnType<typeof readOwnedCartRows>>[number],
  checkout: boolean,
): CartProduct | null {
  if (!product || !sku || product.id !== sku.productId) return null;
  let valid = validCustomization(line.lineKey, line.customization);
  let price = sku.price,
    customizationFee: string | undefined;
  if (valid && line.lineKey)
    try {
      price = nativeUnitPrice(sku.price, line.customization);
      const fee = nativeFeePerUnit(line.customization);
      if (fee !== "0.00") customizationFee = fee;
    } catch {
      valid = false;
    }
  const deleted = sku.deletedAt != null;
  const changed = !sameSkuAttributeRevision(line.attributeRevision, sku.attributeRevision);
  if (
    checkout &&
    (deleted ||
      changed ||
      !valid ||
      !product.enabled ||
      !!product.launchBlocked ||
      quantityError(line.quantity, sku))
  )
    return null;
  return {
    ...line,
    attributeRevision: line.attributeRevision ?? 1,
    ...(deleted
      ? { skuDeleted: true as const, attributeIssue: skuDeletedIssue }
      : changed
        ? { attributeIssue: skuAttributeChanged }
        : {}),
    ...(!valid
      ? { customization: null, customizationIssue: "个性化配置已损坏，请删除后重新设计" }
      : {}),
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    skuId: sku.id,
    skuName: sku.name,
    fullName: [product.name, sku.name].join(" "),
    pictureUrl: deleted
      ? sku.pictureUrl || product.pictureUrl
      : resolveVariantMedia(product.variantMedia, sku, product.pictureUrl).pictureUrl,
    price,
    ...(customizationFee ? { customizationFee, baseUnitPrice: sku.price } : {}),
    ...(checkout
      ? { subtotal: new Decimal(price).mul(line.quantity).toString() }
      : {
          limits: sku.limits,
          enabled: !deleted && product.enabled && !product.launchBlocked,
          stocks: sku.stocks,
          ...(product.launchBlocked ? { launchIssue: "新品尚未开售" } : {}),
        }),
  };
}
/** Pin a server-authoritative displayed promotion so expiry or edits cannot silently
 * turn a previously quoted cart into an ordinary-price checkout. Only unquoted ordinary
 * lines may be changed. Concurrent writes trigger a read retry, not an overwrite. */
async function pinActiveFlashQuotes(db: Database, userId: number, products: CartProduct[]) {
  const quoted = await quoteCartProducts(db, userId, products);
  let conflict = false;
  const conflictIds: number[] = [];
  for (let index = 0; index < products.length; index++) {
    const old = products[index],
      next = quoted[index];
    if (
      old.flashItemId != null ||
      old.lineKey ||
      !old.id ||
      !next.flashItemId ||
      !next.flashUnitPrice
    )
      continue;
    const [write] = await db
      .update(cartItems)
      .set({ flashItemId: next.flashItemId, flashUnitPrice: next.flashUnitPrice })
      .where(
        and(
          eq(cartItems.id, old.id),
          eq(cartItems.userId, userId),
          eq(cartItems.skuId, old.skuId),
          eq(cartItems.quantity, old.quantity),
          eq(cartItems.attributeRevision, old.attributeRevision ?? 1),
          eq(cartItems.lineKey, ""),
          isNull(cartItems.flashItemId),
          isNull(cartItems.flashUnitPrice),
        ),
      );
    if (write.affectedRows !== 1) {
      conflict = true;
      conflictIds.push(old.id);
    }
  }
  return { quoted, conflict, conflictIds };
}
export async function readCart(db: Database, userId: number) {
  for (let attempt = 0; attempt < 3; attempt++) {
    const items = await readOwnedCartRows(db, userId, false);
    const products = items
      .map((item) => projectCartProduct(item, false))
      .filter((item) => item !== null);
    const { quoted, conflict } = await pinActiveFlashQuotes(db, userId, products);
    if (!conflict) return quoted;
  }
  throw new Error("购物车商品已变化，请刷新后重试");
}
export async function readCheckoutDetailed(db: Database, userId: number): Promise<CheckoutRead> {
  const items = await readOwnedCartRows(db, userId, true);
  if (!items.length) return { ok: false, issues: [{ reason: "请选择要结算的商品" }] };
  const issues: CheckoutIssue[] = [];
  const products: CartProduct[] = [];
  const totals = skuQuantities(
    items.map((item) => ({ skuId: item.originalSkuId, quantity: item.quantity })),
  );
  for (const item of items) {
    const product = projectCartProduct(item, false);
    if (!product || !item.sku) {
      issues.push({
        lineId: item.id,
        skuId: item.originalSkuId,
        productName: item.product?.name,
        skuName: item.sku?.name,
        reason: "商品不存在",
      });
      continue;
    }
    const reason = cartIssue(product) || quantityError(totals.get(item.sku.id) ?? 0, item.sku);
    if (reason) {
      issues.push(checkoutRowIssue(product, reason));
      continue;
    }
    const checkoutProduct = projectCartProduct(item, true);
    if (!checkoutProduct) issues.push(checkoutRowIssue(product, "结算商品已变化，请刷新后重试"));
    else products.push(checkoutProduct);
  }
  // Never silently skip a selected line or change its quantity/check state.
  if (issues.length) return { ok: false, issues };
  const { quoted, conflict, conflictIds } = await pinActiveFlashQuotes(db, userId, products);
  if (conflict)
    return {
      ok: false,
      issues: products
        .filter((p) => p.id !== undefined && conflictIds.includes(p.id))
        .map((p) => checkoutRowIssue(p, "结算商品已变化，请刷新后重试")),
    };
  for (const p of quoted) if (p.flashIssue) issues.push(checkoutRowIssue(p, p.flashIssue));
  return issues.length
    ? { ok: false, issues }
    : { ok: true, data: { products: quoted, summary: calcOrderSummary(quoted) } };
}
export async function readCheckout(db: Database, userId: number): Promise<CartCheckout | null> {
  const result = await readCheckoutDetailed(db, userId);
  return result.ok ? result.data : null;
}
