import { OrderStatus } from "@/enums/order";
import { first, pageNumber, positiveNumber, type Query } from "@/lib/query";
export function orderQuery(params: Query) {
  const size = 10;
  return {
    keyword: first(params.q1)?.trim().slice(0, 100),
    status: Object.values(OrderStatus).find((value) => value === first(params.status)),
    page: pageNumber(params.page, size),
    size,
  };
}

type OrderQuery = ReturnType<typeof orderQuery>;

function orderSearchParams(request: OrderQuery) {
  const params = new URLSearchParams({ page: String(request.page) });
  if (request.status) params.set("status", request.status);
  if (request.keyword) params.set("q1", request.keyword);
  return params;
}

export function orderDetailHref(id: number) {
  return `/orders/${id}`;
}

export function orderListReturnHref(id: number, params: Query) {
  if (params.source === "reviews" && Object.keys(params).length === 1)
    return `/orders/reviews#review-${id}`;
  const { page, status, q1 } = params;
  const request = orderQuery(params);
  if (
    typeof page !== "string" ||
    positiveNumber(page) !== request.page ||
    (status !== undefined && status !== request.status) ||
    (q1 !== undefined && q1 !== request.keyword) ||
    Object.keys(params).some((key) => key !== "page" && key !== "status" && key !== "q1")
  )
    return "/orders";
  return `/orders?${orderSearchParams(request)}#order-${id}`;
}
