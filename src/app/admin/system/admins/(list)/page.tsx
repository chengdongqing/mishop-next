import { CollectionRecords } from "@/components/admin/collection-loading";
import { Suspense } from "react";
import { RouteLoadingScope } from "@/components/ui/pagination/route-loading";
import { AdminRouteRefreshButton } from "@/components/admin/collection-controls";
import { Bar } from "@/components/admin/admin-skeleton";
import { AdministratorFilters } from "../controls";
import CreateAdminForm from "../create-admin";
import { administratorUrl } from "../query";
import type { AdministratorSearch } from "@/modules/admin/administrators";
import { getLocale } from "next-intl/server";
import { getAdminT } from "@/i18n/admin/server";
import { readAdministrators } from "@/modules/admin/administrators";
import type { Query } from "@/lib/query";
import { parseAdministratorView } from "../query";
import { permissions } from "@/modules/admin/admin-permissions";
import AdministratorManager from "../manager";
export const metadata = {
  title: "管理员与权限 · 商城管理",
  robots: { index: false, follow: false },
};
export default async function AdministratorsPage({
  searchParams,
}: {
  searchParams: Promise<Query>;
}) {
  const t = await getAdminT();
  const { page, view } = parseAdministratorView(await searchParams);
  const result = readAdministrators(page, view);
  const key = administratorUrl(page, view);
  return (
    <div className="space-y-6">
      <header className="rounded-2xl border admin-page-hero p-6">
        <h1 className="text-3xl font-semibold tracking-tight">{t("system.admins")}</h1>
        <p className="mt-2 text-sm text-neutral-600">{t("system.intro")}</p>
      </header>
      <RouteLoadingScope>
        <section
          data-admin-collection-surface
          className="min-w-0 rounded-xl border border-neutral-200 bg-white shadow-sm"
        >
          <div data-admin-collection-toolbar className="space-y-4 border-b border-neutral-200 p-5">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <Suspense
                fallback={
                  <>
                    <Bar width="140px" height={28} />
                    <Bar width="130px" height={40} />
                  </>
                }
              >
                <Actions result={result} />
              </Suspense>
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-auto">
                <AdministratorFilters view={view} />
              </div>
              <AdminRouteRefreshButton />
            </div>
          </div>
          <div data-admin-collection-view="list">
            <Suspense key={key} fallback={<CollectionRecords />}>
              <Results result={result} view={view} />
            </Suspense>
          </div>
        </section>
      </RouteLoadingScope>
      <section className="rounded-xl border border-neutral-200 bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">{t("system.recent")}</h2>
        <Suspense fallback={<Bar width="100%" height={80} />}>
          <Audit result={result} />
        </Suspense>
      </section>
    </div>
  );
}
type Data = { result: ReturnType<typeof readAdministrators> };
async function Actions({ result }: Data) {
  const [{ roles, total }, t] = await Promise.all([result, getAdminT()]);
  return (
    <>
      <h2 className="text-lg font-semibold">{t("system.adminCount", { n: total })}</h2>
      <CreateAdminForm roles={roles} />
    </>
  );
}
async function Results({ result, view }: Data & { view: AdministratorSearch }) {
  const [{ rows, actorId, total, current, size }, t] = await Promise.all([result, getAdminT()]);
  return (
    <AdministratorManager
      rows={rows.map((r) => ({ ...r, name: r.name || t("system.unnamed") }))}
      actorId={actorId}
      total={total}
      current={current}
      size={size}
      view={view}
    />
  );
}
async function Audit({ result }: Data) {
  const [{ events }, t, locale] = await Promise.all([result, getAdminT(), getLocale()]);
  const labels = (data: Record<string, boolean> | null) =>
    data
      ? permissions
          .filter((p) => data[p.key])
          .map((p) => t(`permission.${p.key}`))
          .join("、") || t("system.none")
      : t("system.noAdmin");
  return (
    <>
      {!events.length ? (
        <p className="py-5 text-sm text-neutral-500">{t("system.emptyAudit")}</p>
      ) : (
        <div className="divide-y divide-neutral-100">
          {events.map((e) => (
            <div key={e.id} className="py-4 text-sm">
              <p className="font-medium">
                {t("system.auditActor", { actor: e.actorId, target: e.targetId })}
              </p>
              <p className="mt-1 text-neutral-600">
                {labels(e.beforeData)} → {labels(e.afterData)}
              </p>
              <p className="mt-1 text-neutral-500">
                {e.reason} · {e.createdAt.toLocaleString(locale, { timeZone: "Asia/Shanghai" })}
              </p>
            </div>
          ))}
        </div>
      )}
    </>
  );
}
