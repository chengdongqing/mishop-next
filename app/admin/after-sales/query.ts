import { first, pageNumber, type Query } from "@/lib/query";
import { afterSaleLabels, type AfterSaleState } from "@/modules/after-sales/states";
import type { AfterSaleSearch } from "@/modules/after-sales/service";
export function parseAfterSaleView(params: Query) {
  const state = Object.keys(afterSaleLabels).find((key) => key === first(params.state)) as
    | AfterSaleState
    | undefined;
  const rawOrder = first(params.orderId);
  const orderId =
    rawOrder && /^[1-9]\d*$/.test(rawOrder) && Number.isSafeInteger(Number(rawOrder))
      ? Number(rawOrder)
      : undefined;
  return {
    page: pageNumber(params.page, 20),
    view: { keyword: first(params.q)?.trim().slice(0, 100) ?? "", state, orderId },
  };
}
export function afterSaleUrl(page: number, view: AfterSaleSearch) {
  const query = new URLSearchParams();
  if (view.keyword) query.set("q", view.keyword);
  if (view.orderId) query.set("orderId", String(view.orderId));
  if (view.state) query.set("state", view.state);
  if (page > 1) query.set("page", String(page));
  return "/admin/after-sales" + (query.size ? "?" + query : "");
}
