import { PlusIcon } from "@heroicons/react/24/outline";
import { ButtonLink } from "@/components/ui/button";
import { permissions } from "@/modules/admin/admin-permissions";
import { readRoles } from "@/modules/admin/role-queries";
import { DeleteRole, RoleFilters, RolePagination } from "./controls";
export const metadata = { title: "角色管理 · 小米商城" };
export default async function Roles({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 64) : "";
  const page =
    typeof params.page === "string" && /^[1-9]\d{0,6}$/.test(params.page) ? Number(params.page) : 1;
  const { rows, ...pagination } = await readRoles(q, page);
  return (
    <section className="space-y-5">
      <header className="rounded-2xl border border-orange-100 bg-gradient-to-br from-white to-orange-50 p-6">
        <p className="mb-2 text-xs font-semibold text-[var(--action-text)]">系统管理</p>
        <h1 className="text-3xl font-semibold tracking-tight">角色管理</h1>
        <p className="mt-2 text-sm text-neutral-600">
          在管理员编辑页分配角色。拥有多个角色时，管理员获得这些角色的全部权限。
        </p>
      </header>
      <div className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm">
        <div className="space-y-4 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-lg font-semibold">角色列表</h2>
            <ButtonLink className="w-auto px-4" href="/admin/system/roles/new">
              <PlusIcon aria-hidden className="mr-1 size-4" />
              新增角色
            </ButtonLink>
          </div>
          <RoleFilters q={q} />
        </div>
        <table className="w-full table-fixed text-left text-sm">
          <colgroup>
            <col className="w-[21%]" />
            <col />
            <col className="w-28" />
            <col className="w-44" />
          </colgroup>
          <thead className="border-y border-neutral-200 bg-neutral-50 text-neutral-600">
            <tr>
              <th className="px-5 py-3 font-medium">角色名称</th>
              <th className="font-medium">业务权限</th>
              <th className="text-center font-medium">成员数</th>
              <th className="pr-5 text-right font-medium">操作</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-neutral-100">
            {rows.map((role) => {
              const labels = permissions.filter((p) => role.grants[p.key]).map((p) => p.label);
              return (
                <tr key={role.id} className="hover:bg-neutral-50/70">
                  <th scope="row" className="break-all px-5 py-4 font-medium">
                    {role.name}
                  </th>
                  <td aria-label={labels.join("、")}>
                    <div className="flex items-center gap-3">
                      <span className="w-10 shrink-0 tabular-nums">{labels.length} 项</span>
                      <span className="truncate text-neutral-500" title={labels.join("、")}>
                        {labels.slice(0, 3).join("、")}
                        {labels.length > 3 ? "等" : ""}
                      </span>
                    </div>
                  </td>
                  <td className="text-center tabular-nums">{role.members}</td>
                  <td className="py-3 pr-5">
                    <div className="flex justify-end gap-2">
                      <ButtonLink
                        size="small"
                        outlined
                        gray
                        className="w-auto rounded-md px-3"
                        href={"/admin/system/roles/" + role.id}
                      >
                        编辑
                      </ButtonLink>
                      <DeleteRole
                        id={role.id}
                        name={role.name}
                        revision={role.revision}
                        assigned={role.members > 0}
                      />
                    </div>
                  </td>
                </tr>
              );
            })}
            {!rows.length && (
              <tr>
                <td colSpan={4} className="py-14 text-center text-neutral-500">
                  {q ? "未找到匹配的角色，请调整搜索条件。" : "暂无角色，请先新增角色。"}
                </td>
              </tr>
            )}
          </tbody>
        </table>
        <div className="flex justify-end border-t border-neutral-200 px-5 py-4">
          <RolePagination {...pagination} q={q} />
        </div>
      </div>
    </section>
  );
}
