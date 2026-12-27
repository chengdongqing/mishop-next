import { expect, it } from "vite-plus/test";
import { calcOrderSummary } from "./summary";

it("空订单的金额和件数均为零", () => {
  expect(calcOrderSummary([])).toEqual({
    productsCount: 0,
    productsAmount: "0",
    shippingFee: "0",
    discountAmount: "0",
    payableAmount: "0",
  });
});
it("按数量累计多种商品，保留十进制精度", () => {
  expect(
    calcOrderSummary([
      { price: "0.10", quantity: 3 },
      { price: "19.99", quantity: 2 },
    ]),
  ).toMatchObject({ productsCount: 5, productsAmount: "40.28", payableAmount: "40.28" });
});
it("金额超过安全整数时仍保留分位", () => {
  expect(calcOrderSummary([{ price: "9007199254740993.01", quantity: 1 }]).payableAmount).toBe(
    "9007199254740993.01",
  );
});

it("accounts for actual promotional discounts without applying them twice", () => {
  expect(
    calcOrderSummary([
      { price: "49.00", ordinaryPrice: "100.00", quantity: 2 },
      { price: "21.50", quantity: 1 },
    ]),
  ).toMatchObject({
    productsCount: 3,
    productsAmount: "221.5",
    discountAmount: "102",
    shippingFee: "0",
    payableAmount: "119.5",
  });
});

it("uses the actual subtotal even when a reference price is stale or lower", () => {
  expect(
    calcOrderSummary([
      { price: "12.50", ordinaryPrice: "8.00", quantity: 2 },
      { price: "1.10", ordinaryPrice: "3.00", quantity: 1 },
    ]),
  ).toEqual({
    productsCount: 3,
    productsAmount: "28",
    discountAmount: "1.9",
    shippingFee: "0",
    payableAmount: "26.1",
  });
});
