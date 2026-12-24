import { OrderStatus } from "@/enums/order";
import { first, pageNumber, type Query } from "@/lib/query";
export function orderQuery(params: Query) {
  const size = 10;
  return {
    keyword: first(params.q1),
    status: Object.values(OrderStatus).find((value) => value === first(params.status)),
    page: pageNumber(params.page, size),
    size,
  };
}
