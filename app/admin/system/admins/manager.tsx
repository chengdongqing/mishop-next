"use client";
import { ButtonLink } from "@/components/ui/button";
import CreateAdminForm from "./create-admin";
import { AdministratorFilters, AdministratorPagination } from "./controls";
import type { AdministratorSearch } from "@/modules/admin/administrators";
import { permissions, type Permissions } from "@/modules/admin/admin-permissions";
type Admin = { id: number; name: string; phone: string } & Permissions & {
    canManageAdministrators: boolean;
    enabled: boolean;
    roleNames: string[];
  };
export default function AdministratorManager({
  roles,
  rows,
  actorId,
  total,
  current,
  size,
  view,
}: {
  roles: { id: number; name: string; grants: Record<string, boolean> }[];
  rows: Admin[];
  actorId: number;
  total: number;
  current: number;
  size: number;
  view: AdministratorSearch;
}) {
  return (
    <div className="space-y-5">
      <section className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="border-b border-neutral-200 p-5 space-y-4">
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-lg font-semibold">后台管理员 · {total}</h2>
            <CreateAdminForm roles={roles} />
          </div>
          <AdministratorFilters view={view} />
        </div>
        {!rows.length && (
          <p className="py-10 text-center text-neutral-500 text-sm">没有符合条件的管理员</p>
        )}
        {rows.map((row) => (
          <div key={row.id} className="border-b border-neutral-100 p-5 last:border-0">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <p className="font-medium">
                  {row.name || "未设置昵称"}
                  {!row.canManageAdministrators && (
                    <span className="ml-2 text-xs font-normal text-neutral-500">
                      {row.roleNames.join(" · ") || "自定义岗位"}
                    </span>
                  )}{" "}
                  {actorId === row.id && (
                    <span className="text-xs text-neutral-500">（当前账号）</span>
                  )}
                </p>
                <p className="text-xs text-neutral-500">
                  {row.phone} · #{row.id} · {row.enabled ? "已启用" : "已禁用"}
                </p>
              </div>
              {row.canManageAdministrators ? (
                <span className="rounded bg-orange-50 px-3 py-1 text-xs font-medium text-orange-800">
                  系统所有者 · 受保护
                </span>
              ) : (
                <div className="flex gap-2">
                  <ButtonLink
                    outlined
                    size="small"
                    className="w-auto px-3"
                    href={`/admin/system/admins/${row.id}`}
                  >
                    编辑权限
                  </ButtonLink>
                  <ButtonLink
                    outlined
                    gray
                    size="small"
                    className="w-auto px-3"
                    href={`/admin/system/admins/${row.id}?mode=remove`}
                  >
                    移除管理员
                  </ButtonLink>
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap gap-2">
              {permissions
                .filter((p) => row[p.key])
                .map((p) => (
                  <span
                    key={p.key}
                    aria-label={p.label}
                    className="rounded bg-neutral-100 px-2 py-1 text-xs text-neutral-700"
                  >
                    {p.label}
                  </span>
                ))}
              {row.canManageAdministrators && (
                <span className="rounded bg-orange-50 px-2 py-1 text-xs text-orange-800">
                  管理员权限管理
                </span>
              )}
              {!row.canManageAdministrators && !permissions.some((p) => row[p.key]) && (
                <span className="text-xs text-neutral-500">未配置业务权限</span>
              )}
            </div>
          </div>
        ))}
        <div className="flex justify-end px-5 py-4">
          <AdministratorPagination total={total} size={size} current={current} view={view} />
        </div>
      </section>
    </div>
  );
}
