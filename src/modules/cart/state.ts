import Decimal from "decimal.js";
import type { CartProduct } from "@/types/product";
import { calcOrderSummary } from "@/modules/orders/summary";
import {
  CartError,
  quantityError,
  sameSkuAttributeRevision,
  skuAttributeChanged,
  skuDeletedIssue,
} from "./rules";

export type CartChange =
  | { type: "add"; product: CartProduct }
  | { type: "remove"; skuId: number; lineKey?: string }
  | { type: "quantity"; skuId: number; lineKey?: string; quantity: number }
  | { type: "check"; skuId: number; lineKey?: string; checked: boolean }
  | { type: "checkAll"; checked: boolean }
  | { type: "removeSelected" };

export function sameCartLine(
  a: { skuId: number; lineKey?: string | null },
  b: { skuId: number; lineKey?: string | null },
) {
  return a.skuId === b.skuId && (a.lineKey ?? "") === (b.lineKey ?? "");
}
export function cartLineIdentity(line: { skuId: number; lineKey?: string | null }) {
  return line.skuId + ":" + (line.lineKey ?? "");
}
// 无库存快照时只校验数量和限购。登录用户的实时限制以服务端为准。
function guestQuantity(product: CartProduct, quantity: number) {
  const error = quantityError(quantity, {
    stocks: product.stocks ?? Number.MAX_SAFE_INTEGER,
    limits: product.limits ?? null,
  });
  if (error) throw new CartError(error);
  return quantity;
}

export function reduceCart(products: CartProduct[], change: CartChange): CartProduct[] {
  switch (change.type) {
    case "add": {
      const existing = products.find((p) => sameCartLine(p, change.product));
      const units = change.product.guestCustomization ? change.product.quantity : 1;
      if (!existing)
        return [{ ...change.product, quantity: guestQuantity(change.product, units) }, ...products];
      return products.map((p) =>
        p === existing
          ? {
              ...p,
              ...change.product,
              checked: p.checked,
              quantity: guestQuantity(change.product, p.quantity + units),
            }
          : p,
      );
    }
    case "quantity":
      return products.map((p) =>
        sameCartLine(p, change) ? { ...p, quantity: change.quantity } : p,
      );
    case "check":
      return products.map((p) => (sameCartLine(p, change) ? { ...p, checked: change.checked } : p));
    case "checkAll":
      return products.map((p) =>
        p.skuDeleted
          ? { ...p, checked: false }
          : p.checked === change.checked
            ? p
            : { ...p, checked: change.checked },
      );
    case "remove":
      return products.filter((p) => !sameCartLine(p, change));
    case "removeSelected":
      return products.filter((p) => !p.checked);
  }
}

export function applyGuestChange(products: CartProduct[], change: CartChange) {
  if (change.type === "add") {
    if (
      change.product.skuDeleted ||
      products.some((p) => sameCartLine(p, change.product) && p.skuDeleted)
    )
      throw new CartError(skuDeletedIssue);
    const old = products.find((p) => sameCartLine(p, change.product));
    if (
      !old &&
      (products.length >= 100 ||
        (change.product.guestCustomization &&
          products.filter((p) => p.guestCustomization).length >= 30))
    )
      throw new CartError("购物车商品数量超出限制");
    const currentUnits = products
      .filter((p) => p.skuId === change.product.skuId)
      .reduce((n, p) => n + p.quantity, 0);
    guestQuantity(
      change.product,
      currentUnits + (change.product.guestCustomization ? change.product.quantity : 1),
    );
    if (old && !sameSkuAttributeRevision(old.attributeRevision, change.product.attributeRevision))
      throw new CartError(skuAttributeChanged);
    if (
      old?.flashItemId &&
      (old.flashItemId !== change.product.flashItemId ||
        !new Decimal(old.flashUnitPrice ?? "0").eq(change.product.flashUnitPrice ?? "0"))
    )
      throw new CartError("闪购价格已变化，请重新确认");
  }
  if (
    change.type === "check" &&
    change.checked &&
    products.some((p) => sameCartLine(p, change) && p.skuDeleted)
  )
    throw new CartError(skuDeletedIssue);
  if (change.type === "quantity") {
    const item = products.find((p) => sameCartLine(p, change));
    if (item?.skuDeleted) throw new CartError(skuDeletedIssue);
    if (item)
      guestQuantity(
        item,
        change.quantity +
          products
            .filter((p) => p.skuId === item.skuId && !sameCartLine(p, item))
            .reduce((n, p) => n + p.quantity, 0),
      );
  }
  return reduceCart(products, change);
}

export function cartIssue(product: CartProduct) {
  if (product.skuDeleted) return skuDeletedIssue;
  if (product.flashIssue) return product.flashIssue;
  if (product.launchIssue) return product.launchIssue;
  if (product.attributeIssue) return product.attributeIssue;
  if (product.customizationIssue) return product.customizationIssue;
  if (product.enabled === false) return "商品已下架";
  if (product.stocks === 0) return "该规格暂时缺货";
  return quantityError(product.quantity, {
    stocks: product.stocks ?? Number.MAX_SAFE_INTEGER,
    limits: product.limits ?? null,
  });
}

export function cartSummary(products: CartProduct[]) {
  const selectedProducts = products.filter((p) => p.checked && !p.skuDeleted);
  const total = calcOrderSummary(products.filter((p) => !p.skuDeleted));
  const selected = calcOrderSummary(selectedProducts);
  return {
    products,
    selectedProducts,
    totalCount: total.productsCount,
    totalAmount: total.payableAmount,
    selectedCount: selected.productsCount,
    selectedAmount: selected.payableAmount,
  };
}
