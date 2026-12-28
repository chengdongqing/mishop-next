import { Suspense } from "react";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import AdminPageHeader from "@/components/admin/page-header";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { collectionListClasses } from "@/components/admin/collection-view-styles";
import { CollectionRows } from "@/components/admin/collection-loading";
import { Bar } from "@/components/admin/admin-skeleton";
import { getAdminT } from "@/i18n/admin/server";
import { readAdministratorList, type AdministratorSearch } from "@/modules/admin/administrators";
import type { Query } from "@/lib/query";
import { AdministratorFilters, AdministratorPagination } from "../controls";
import CreateAdminForm from "../create-admin";
import AdministratorRows from "../manager";
import { administratorUrl, parseAdministratorView } from "../query";

export const metadata = {
  title: "管理员管理 · 商城管理",
  robots: { index: false, follow: false },
};

export default async function AdministratorsPage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const t = await getAdminT();
  const { page, view } = parseAdministratorView(await searchParams);
  const result = readAdministratorList(page, view);
  const key = administratorUrl(page, view);
  return (
    <section className="min-w-0">
      <AdminPageHeader
        variant="workspace"
        title={t("nav.admins")}
        description={t("system.intro")}
        actions={
          <Suspense fallback={<Bar width="130px" height={32} />}>
            <CreateAction result={result} />
          </Suspense>
        }
      />
      <RouteLoadingScope>
        <div data-admin-collection-surface className="min-w-0">
          <div data-admin-collection-toolbar className={collectionListClasses.toolbar}>
            <AdministratorFilters view={view} />
            <div className="ms-auto">
              <AdminRouteRefreshButton />
            </div>
          </div>
          <div data-admin-collection-view="list" className="overflow-x-auto">
            <table className={collectionListClasses.table + " min-w-[760px]"}>
              <caption className="sr-only">{t("nav.admins")}</caption>
              <colgroup>
                <col className="w-[26%]" />
                <col className="w-[20%]" />
                <col />
                <col className="w-24" />
                <col className="w-28" />
              </colgroup>
              <thead className={collectionListClasses.heading}>
                <tr>
                  <th scope="col" className="p-4 text-start">
                    {t("header.admin")}
                  </th>
                  <th scope="col" className="px-2 text-start">
                    {t("system.roleName")}
                  </th>
                  <th scope="col" className="px-2 text-start">
                    {t("system.business")}
                  </th>
                  <th scope="col" className="px-2">
                    {t("common.status")}
                  </th>
                  <th scope="col" className="px-2">
                    {t("common.actions")}
                  </th>
                </tr>
              </thead>
              <Suspense
                key={key}
                fallback={
                  <CollectionRows columns={5} imageColumn={-1} loading count={0}>
                    {null}
                  </CollectionRows>
                }
              >
                <AdministratorRows result={result} />
              </Suspense>
            </table>
          </div>
          <div className={collectionListClasses.pagination}>
            <Suspense key={key} fallback={<Bar width="180px" height={32} />}>
              <Pages result={result} view={view} page={page} />
            </Suspense>
          </div>
        </div>
      </RouteLoadingScope>
    </section>
  );
}
type Data = { result: ReturnType<typeof readAdministratorList> };
async function CreateAction({ result }: Data) {
  return <CreateAdminForm roles={(await result).roles} />;
}
async function Pages({ result, view, page }: Data & { view: AdministratorSearch; page: number }) {
  const { current, total, size } = await result;
  return (
    <AdministratorPagination
      requested={page}
      current={current}
      total={total}
      size={size}
      view={view}
    />
  );
}
