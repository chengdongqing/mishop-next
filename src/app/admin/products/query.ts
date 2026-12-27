import type { CatalogFilter, CatalogSort, CatalogDirection } from "@/modules/admin/catalog";
export type CatalogView = {
  filter: CatalogFilter;
  query: string;
  category?: number;
  sort: CatalogSort;
  direction: CatalogDirection;
};
export function catalogUrl(page: number, view: CatalogView) {
  const p = new URLSearchParams();
  if (page > 1) p.set("page", String(page));
  if (view.filter !== "all") p.set("filter", view.filter);
  if (view.query) p.set("q", view.query);
  if (view.category) p.set("category", String(view.category));
  if (view.sort !== "newest") {
    p.set("sort", view.sort);
    p.set("dir", view.direction);
  }
  const q = p.toString();
  return "/admin/products" + (q ? "?" + q : "");
}
