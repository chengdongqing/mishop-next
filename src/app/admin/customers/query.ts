import { first, pageNumber, type Query } from "@/lib/query";
import type { CustomerView } from "@/modules/admin/customers";
export function parseCustomerView(params: Query): { page: number; view: CustomerView } {
  const filter = first(params.filter),
    sort = first(params.sort);
  return {
    page: pageNumber(params.page, 20),
    view: {
      keyword: first(params.q)?.trim().slice(0, 80) ?? "",
      filter: filter === "buyers" || filter === "repeat" || filter === "new" ? filter : "all",
      sort: sort === "amount" || sort === "orders" ? sort : "registered",
      direction: first(params.dir) === "asc" ? "asc" : "desc",
    },
  };
}
export function customerUrl(page: number, view: CustomerView) {
  const params = new URLSearchParams();
  if (page > 1) params.set("page", String(page));
  if (view.keyword) params.set("q", view.keyword);
  if (view.filter !== "all") params.set("filter", view.filter);
  if (view.sort !== "registered") params.set("sort", view.sort);
  if (view.direction === "asc") params.set("dir", "asc");
  return "/admin/customers" + (params.size ? "?" + params : "");
}
