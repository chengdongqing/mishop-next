import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { AdminRowAction } from "@/components/admin/row-actions";
import { CollectionRows } from "@/components/admin/collection-loading";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { RoutePagination } from "@/components/ui/pagination";
import { getAdminT } from "@/i18n/admin/server";
import { PlusIcon } from "@heroicons/react/24/outline";
import { ButtonLink } from "@/components/ui/button";
import { permissions } from "@/modules/admin/admin-permissions";
import { readRoles } from "@/modules/admin/role-queries";
import { DeleteRole, RoleFilters } from "../controls";
export const metadata = { title: "角色管理 · 小米商城" };
export default async function Roles({
  searchParams,
}: {
  searchParams: Promise<{ q?: string; page?: string }>;
}) {
  const t = await getAdminT();
  const params = await searchParams;
  const q = typeof params.q === "string" ? params.q.trim().slice(0, 64) : "";
  const page =
    typeof params.page === "string" && /^[1-9]\d{0,6}$/.test(params.page) ? Number(params.page) : 1;
  const result = readRoles(q, page);
  return (
    <section className="space-y-5">
      <header className="rounded-2xl border admin-page-hero p-6">
        <h1 className="text-3xl font-semibold tracking-tight">{t("nav.roles")}</h1>
        <p className="mt-2 text-sm text-neutral-600">{t("system.roleIntro")}</p>
      </header>
      <RouteLoadingScope>
        <div
          data-admin-collection-surface
          className="overflow-hidden rounded-xl border border-neutral-200 bg-white shadow-sm"
        >
          <div data-admin-collection-toolbar className="flex flex-wrap items-center gap-3 p-5">
            <div className="min-w-0 flex-auto">
              <RoleFilters q={q} />
            </div>
            <AdminRouteRefreshButton />
            <div className="flex items-center justify-between">
              <ButtonLink className="w-auto px-4" href="/admin/system/roles/new">
                <PlusIcon aria-hidden className="me-1 size-4" />
                {t("system.addRole")}
              </ButtonLink>
            </div>
          </div>
          <div data-admin-collection-view="list" className="overflow-x-auto">
            <table className="min-w-[640px] w-full table-fixed text-start text-sm">
              <colgroup>
                <col className="w-[21%]" />
                <col />
                <col className="w-28" />
                <col className="w-44" />
              </colgroup>
              <thead className="border-y border-neutral-200 bg-neutral-50 text-neutral-600">
                <tr>
                  <th className="px-5 py-3 font-medium">{t("system.roleName")}</th>
                  <th className="font-medium">{t("system.business")}</th>
                  <th className="text-center font-medium">{t("system.members")}</th>
                  <th className="pe-5 text-end font-medium">{t("common.actions")}</th>
                </tr>
              </thead>
              <Suspense
                key={q + ":" + page}
                fallback={
                  <CollectionRows columns={4} count={0} imageColumn={-1} loading>
                    {null}
                  </CollectionRows>
                }
              >
                <RoleRows result={result} q={q} />
              </Suspense>
            </table>
          </div>
          <div className="flex justify-end border-t border-neutral-200 px-5 py-4">
            <Suspense key={q + ":" + page} fallback={<Bar width="180px" height={32} />}>
              <Pages result={result} q={q} />
            </Suspense>
          </div>
        </div>
      </RouteLoadingScope>
    </section>
  );
}

type Results = { result: Promise<Awaited<ReturnType<typeof readRoles>>>; q: string };
async function RoleRows({ result, q }: Results) {
  const [{ rows }, t] = await Promise.all([result, getAdminT()]);
  return (
    <CollectionRows columns={4} count={rows.length} imageColumn={-1}>
      {rows.map((role) => {
        const labels = permissions
          .filter((p) => role.grants[p.key])
          .map((p) => t(`permission.${p.key}`));
        return (
          <tr key={role.id} className="border-b border-neutral-100 hover:bg-neutral-50/70">
            <th scope="row" className="break-all px-5 py-4 font-medium">
              {role.name}
            </th>
            <td aria-label={labels.join("、")}>
              <div className="flex items-center gap-3">
                <span className="w-10 shrink-0 tabular-nums">{labels.length}</span>
                <span className="truncate text-neutral-500" title={labels.join("、")}>
                  {labels.slice(0, 3).join("、")}
                  {labels.length > 3 ? t("system.itemsMore") : ""}
                </span>
              </div>
            </td>
            <td className="text-center tabular-nums">{role.members}</td>
            <td className="py-3 pe-5">
              <div className="flex justify-end gap-2">
                <AdminRowAction
                  icon={<PencilSquareIcon className="size-[18px]" />}
                  href={"/admin/system/roles/" + role.id}
                  label={t("common.edit")}
                />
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
            {q ? t("system.roleNotFound") : t("system.noRoles")}
          </td>
        </tr>
      )}
    </CollectionRows>
  );
}
async function Pages({ result, q }: Results) {
  const pagination = await result;
  return (
    <RoutePagination
      compact
      showTotal
      current={pagination.current}
      total={pagination.total}
      pageSize={pagination.size}
      href={"/admin/system/roles?" + new URLSearchParams({ q })}
      explicitFirst
    />
  );
}
