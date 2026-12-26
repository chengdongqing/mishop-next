import Decimal from "decimal.js";
import type { CartProduct } from "@/types/product";
import { calcOrderSummary } from "@/modules/orders/summary";
import { CartError, quantityError, sameSkuAttributeRevision, skuAttributeChanged } from "./rules";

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
      if (!existing)
        return [...products, { ...change.product, quantity: guestQuantity(change.product, 1) }];
      return products.map((p) =>
        p === existing
          ? {
              ...p,
              ...change.product,
              checked: p.checked,
              quantity: guestQuantity(change.product, p.quantity + 1),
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
        p.checked === change.checked ? p : { ...p, checked: change.checked },
      );
    case "remove":
      return products.filter((p) => !sameCartLine(p, change));
    case "removeSelected":
      return products.filter((p) => !p.checked);
  }
}

export function applyGuestChange(products: CartProduct[], change: CartChange) {
  if (change.type === "add") {
    const old = products.find((p) => sameCartLine(p, change.product));
    if (old && !sameSkuAttributeRevision(old.attributeRevision, change.product.attributeRevision))
      throw new CartError(skuAttributeChanged);
    if (
      old?.flashItemId &&
      (old.flashItemId !== change.product.flashItemId ||
        !new Decimal(old.flashUnitPrice ?? "0").eq(change.product.flashUnitPrice ?? "0"))
    )
      throw new CartError("闪购价格已变化，请重新确认");
  }
  if (change.type === "quantity") {
    const item = products.find((p) => sameCartLine(p, change));
    if (item) guestQuantity(item, change.quantity);
  }
  return reduceCart(products, change);
}

export function cartIssue(product: CartProduct) {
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
  const selectedProducts = products.filter((p) => p.checked);
  const total = calcOrderSummary(products);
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
