import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import { CollectionRows } from "@/components/admin/collection-loading";
import {
  AdminCollectionAction,
  AdminRouteRefreshButton,
} from "@/components/admin/collection-controls";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { RoutePagination } from "@/components/ui/pagination";
import { getAdminT } from "@/i18n/admin/server";
import AdminPageHeader from "@/components/admin/page-header";
import { collectionListClasses } from "@/components/admin/collection-view-styles";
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
    <section className="min-w-0">
      <AdminPageHeader
        variant="workspace"
        title={t("nav.roles")}
        description={t("system.roleIntro")}
        actions={<AdminCollectionAction kind="create" href="/admin/system/roles/new" />}
      />
      <RouteLoadingScope>
        <div data-admin-collection-surface className="min-w-0">
          <div data-admin-collection-toolbar className={collectionListClasses.toolbar}>
            <div className="min-w-0 flex-auto">
              <RoleFilters q={q} />
            </div>
            <AdminRouteRefreshButton />
          </div>
          <div data-admin-collection-view="list" className="overflow-x-auto">
            <table className={collectionListClasses.table + " min-w-[640px]"}>
              <caption className="sr-only">{t("nav.roles")}</caption>
              <colgroup>
                <col className="w-[21%]" />
                <col />
                <col className="w-28" />
                <col className="w-28" />
              </colgroup>
              <thead className={collectionListClasses.heading}>
                <tr>
                  <th scope="col" className="p-4 text-start">
                    {t("system.roleName")}
                  </th>
                  <th scope="col" className="px-2 text-start">
                    {t("system.business")}
                  </th>
                  <th scope="col" className="px-2">
                    {t("system.members")}
                  </th>
                  <th scope="col" className="px-2">
                    {t("common.actions")}
                  </th>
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
          <div className={collectionListClasses.pagination}>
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
          <tr key={role.id}>
            <th scope="row" className="wrap-anywhere p-4 text-start font-semibold">
              {role.name}
            </th>
            <td className="px-2 text-start" aria-label={labels.join("、")}>
              <div className="flex items-center gap-3">
                <span className="w-10 shrink-0 tabular-nums">{labels.length}</span>
                <span className="truncate text-neutral-500" title={labels.join("、")}>
                  {labels.slice(0, 3).join("、")}
                  {labels.length > 3 ? t("system.itemsMore") : ""}
                </span>
              </div>
            </td>
            <td className="text-center tabular-nums">{role.members}</td>
            <td className="px-2 py-3">
              <AdminRowActions>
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
              </AdminRowActions>
            </td>
          </tr>
        );
      })}
      {!rows.length && (
        <tr>
          <td colSpan={4} className="py-16 text-center text-neutral-500">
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
