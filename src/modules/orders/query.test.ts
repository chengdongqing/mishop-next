import { expect, it } from "vite-plus/test";
import { orderDetailHref, orderListReturnHref, orderQuery } from "./query";

it("uses a clean detail URL and still supports old explicit list fallback URLs", () => {
  expect(orderDetailHref(43)).toBe("/orders/43");
  const request = orderQuery({ page: "2", status: "completed", q1: "  SKU & 订单  " });
  const params = { page: String(request.page), status: request.status, q1: request.keyword };
  expect(orderListReturnHref(43, params)).toBe(
    "/orders?page=2&status=completed&q1=SKU+%26+%E8%AE%A2%E5%8D%95#order-43",
  );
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

it("returns review-origin order links to the specific review without accepting arbitrary routes", () => {
  expect(orderListReturnHref(43, { source: "reviews" })).toBe("/orders/reviews#review-43");
  expect(orderListReturnHref(43, { source: "reviews", returnTo: "//invalid" })).toBe("/orders");
  expect(orderListReturnHref(43, { source: "//invalid" })).toBe("/orders");
});
