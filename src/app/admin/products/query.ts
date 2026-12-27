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

export function catalogDetailUrl(id: number, listHref: string) {
  const from = listHref.split("?", 2)[1];
  return `/admin/products/${id}` + (from ? `?${new URLSearchParams({ from })}` : "?from=");
}

export function catalogReturnUrl(id: string, from?: string | string[]) {
  if (typeof from !== "string") return "/admin/products";
  const source = new URLSearchParams(from.slice(0, 1000));
  const query = new URLSearchParams();
  for (const key of ["page", "filter", "q", "category", "sort", "dir"]) {
    const value = source.get(key);
    if (value) query.set(key, value);
  }
  const search = query.toString();
  return "/admin/products" + (search ? `?${search}` : "") + `#product-${id}`;
}
