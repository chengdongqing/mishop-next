import { first, pageNumber, type Query } from "@/lib/query";
import { permissions } from "@/modules/admin/admin-permissions";
import type { AdministratorSearch } from "@/modules/admin/administrators";
export function parseAdministratorView(params: Query): { page: number; view: AdministratorSearch } {
  const raw = first(params.permission);
  const permission = raw === "owner" ? "owner" : permissions.find((p) => p.key === raw)?.key;
  return {
    page: pageNumber(params.page, 20),
    view: { keyword: first(params.q)?.trim().slice(0, 100) ?? "", permission },
  };
}
export function administratorUrl(page: number, view: AdministratorSearch) {
  const params = new URLSearchParams();
  if (view.keyword) params.set("q", view.keyword);
  if (view.permission) params.set("permission", view.permission);
  if (page > 1) params.set("page", String(page));
  return "/admin/system/admins" + (params.size ? "?" + params : "");
}
