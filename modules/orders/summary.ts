import Decimal from "decimal.js";
import type { CartCheckout } from "@/types/cart";
/**
 * 计算订单汇总信息
 */
export function calcOrderSummary(
  products: readonly { price: string; quantity: number; ordinaryPrice?: string | null }[],
): CartCheckout["summary"] {
  // 总件数
  const productsCount = products.reduce((acc, product) => {
    return acc + product.quantity;
  }, 0);
  // 商品总价
  const productsAmount = products.reduce((acc, product) => {
    return new Decimal(product.ordinaryPrice ?? product.price)
      .mul(product.quantity)
      .plus(acc)
      .toString();
  }, "0");
  // 优惠金额
  const discountAmount = products.reduce((acc, product) => {
    const discount = new Decimal(product.ordinaryPrice ?? product.price).minus(product.price);
    return acc.plus(Decimal.max(0, discount).mul(product.quantity));
  }, new Decimal(0));
  // 运费
  const shippingFee = 0;
  // 应付金额
  const payableAmount = new Decimal(productsAmount)
    .minus(discountAmount)
    .plus(shippingFee)
    .toString();

  return {
    productsCount,
    productsAmount,
    discountAmount: discountAmount.toString(),
    shippingFee: shippingFee.toString(),
    payableAmount,
  };
}
