import Decimal from "decimal.js";
import type { CartCheckout } from "@/types/cart";
/**
 * 计算订单汇总信息
 */
export function calcOrderSummary(
  products: readonly { price: string; quantity: number }[],
): CartCheckout["summary"] {
  // 总件数
  const productsCount = products.reduce((acc, product) => {
    return acc + product.quantity;
  }, 0);
  // 商品总价
  const productsAmount = products.reduce((acc, product) => {
    return new Decimal(product.price).mul(product.quantity).plus(acc).toString();
  }, "0");
  // 优惠金额
  const discountAmount = 0;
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
