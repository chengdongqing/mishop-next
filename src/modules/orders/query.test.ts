import { expect, it } from "vite-plus/test";
import { orderDetailHref, orderListReturnHref, orderQuery } from "./query";

it("round trips only the normalized list filters and anchors the original order", () => {
  const detail = orderDetailHref(
    43,
    orderQuery({ page: "2", status: "completed", q1: "  SKU & 订单  ", returnTo: "//invalid" }),
  );
  expect(detail).toBe("/orders/43?page=2&status=completed&q1=SKU+%26+%E8%AE%A2%E5%8D%95");
  const params = Object.fromEntries(new URL(detail, "https://orders.invalid").searchParams);
  expect(orderListReturnHref(43, params)).toBe(detail.replace("/43?", "?") + "#order-43");
});

it.each([
  {},
  { page: "2", returnTo: "//invalid" },
  { page: "-2" },
  { page: "9007199254740990" },
  { page: ["2", "3"] },
  { page: "2", status: "invalid" },
  { page: "2", q1: "x".repeat(101) },
])("falls back to the order list for direct or invalid sources %j", (params) => {
  expect(orderListReturnHref(43, params)).toBe("/orders");
});
