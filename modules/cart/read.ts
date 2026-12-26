import type { Database } from "@/infrastructure/database";
import { cartItems, products, productSkus } from "@/lib/schema";
import { and, eq } from "drizzle-orm";
import Decimal from "decimal.js";
import type { CartCheckout } from "@/types/cart";
import type { CartProduct } from "@/types/product";
import { assertLineSchema } from "./schema-readiness";
import { validCustomization } from "./customization";
import {
  quantityError,
  skuQuantities,
  sameSkuAttributeRevision,
  skuAttributeChanged,
} from "./rules";
import { calcOrderSummary } from "../orders/summary";

// 保留缺失的关联行，以免结算时静默漏掉已勾选商品。
async function rows(db: Database, userId: number, selected: boolean) {
  await assertLineSchema(db, "cart_items");
  return db
    .select({
      id: cartItems.id,
      quantity: cartItems.quantity,
      checked: cartItems.checked,
      lineKey: cartItems.lineKey,
      customization: cartItems.customization,
      attributeRevision: cartItems.attributeRevision,
      product: {
        id: products.id,
        name: products.name,
        slug: products.slug,
        enabled: products.enabled,
      },
      sku: {
        id: productSkus.id,
        productId: productSkus.productId,
        name: productSkus.name,
        pictureUrl: productSkus.pictureUrl,
        price: productSkus.price,
        limits: productSkus.limits,
        stocks: productSkus.stocks,
        attributeRevision: productSkus.attributeRevision,
      },
    })
    .from(cartItems)
    .leftJoin(products, eq(products.id, cartItems.productId))
    .leftJoin(productSkus, eq(productSkus.id, cartItems.skuId))
    .where(and(eq(cartItems.userId, userId), selected ? eq(cartItems.checked, true) : undefined))
    .orderBy(cartItems.id);
}
function toProduct(
  { product, sku, ...line }: Awaited<ReturnType<typeof rows>>[number],
  checkout: boolean,
): CartProduct | null {
  if (!product || !sku || product.id !== sku.productId) return null;
  const valid = validCustomization(line.lineKey, line.customization);
  const changed = !sameSkuAttributeRevision(line.attributeRevision, sku.attributeRevision);
  if (checkout && (changed || !valid || !product.enabled || quantityError(line.quantity, sku)))
    return null;
  return {
    ...line,
    attributeRevision: line.attributeRevision ?? 1,
    ...(changed ? { attributeIssue: skuAttributeChanged } : {}),
    ...(!valid
      ? { customization: null, customizationIssue: "个性化配置已损坏，请删除后重新设计" }
      : {}),
    productId: product.id,
    productName: product.name,
    productSlug: product.slug,
    skuId: sku.id,
    skuName: sku.name,
    fullName: [product.name, sku.name].join(" "),
    pictureUrl: sku.pictureUrl,
    price: sku.price,
    ...(checkout
      ? { subtotal: new Decimal(sku.price).mul(line.quantity).toString() }
      : { limits: sku.limits, enabled: product.enabled, stocks: sku.stocks }),
  };
}
export async function readCart(db: Database, userId: number) {
  const items = await rows(db, userId, false);
  return items.map((item) => toProduct(item, false)).filter((item) => item !== null);
}
export async function readCheckout(db: Database, userId: number): Promise<CartCheckout | null> {
  const items = await rows(db, userId, true);
  if (!items.length) return null;
  const products: CartProduct[] = [];
  for (const item of items) {
    const product = toProduct(item, true);
    if (!product) return null;
    products.push(product);
  }
  const totals = skuQuantities(products);
  if (items.some(({ sku }) => !sku || quantityError(totals.get(sku.id) ?? 0, sku))) return null;
  return { products, summary: calcOrderSummary(products) };
}
