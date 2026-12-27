import { OrderStatus } from "@/enums/order";
import { first, pageNumber, positiveNumber, type Query } from "@/lib/query";
import type { AdminOrderSearch } from "@/modules/admin/orders";

export function parseOrderView(params: Query): { page: number; view: AdminOrderSearch } {
  const rawSort = first(params.sort);
  return {
    page: pageNumber(params.page, 20),
    view: {
      keyword: first(params.q)?.trim().slice(0, 100) ?? "",
      customer: positiveNumber(params.customer),
      status: Object.values(OrderStatus).find((status) => status === first(params.status)),
      sort: rawSort === "amount" || rawSort === "quantity" ? rawSort : "created",
      direction: first(params.dir) === "asc" ? "asc" : "desc",
    },
  };
}

export function orderUrl(page: number, view: AdminOrderSearch) {
  const params = new URLSearchParams();
  if (view.keyword) params.set("q", view.keyword);
  if (view.customer) params.set("customer", String(view.customer));
  if (view.status) params.set("status", view.status);
  if (view.sort !== "created") params.set("sort", view.sort);
  if (view.direction === "asc") params.set("dir", "asc");
  if (page > 1) params.set("page", String(page));
  return "/admin/orders" + (params.size ? "?" + params : "");
}
