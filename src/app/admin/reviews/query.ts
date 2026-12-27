import { first, pageNumber, type Query } from "@/lib/query";
import type { ReviewSearch } from "@/modules/admin/reviews";
export function reviewView(params: Query) {
  const raw = first(params.visible),
    rating = Number(first(params.rating));
  return {
    page: pageNumber(params.page, 20),
    view: {
      keyword: first(params.q)?.trim().slice(0, 100) ?? "",
      visible: raw === "1" ? true : raw === "0" ? false : undefined,
      rating: [1, 2, 3, 4, 5].includes(rating) ? rating : undefined,
    },
  };
}
export function reviewUrl(page: number, view: ReviewSearch) {
  const query = new URLSearchParams();
  if (view.keyword) query.set("q", view.keyword);
  if (view.visible !== undefined) query.set("visible", view.visible ? "1" : "0");
  if (view.rating) query.set("rating", String(view.rating));
  if (page > 1) query.set("page", String(page));
  return "/admin/reviews" + (query.size ? "?" + query : "");
}
