import { Suspense } from "react";
import { Bar } from "@/components/admin/admin-skeleton";
import { getAdminT } from "@/i18n/admin/server";
import { requireOwner } from "@/modules/admin/administrators";
import { permissions } from "@/modules/admin/admin-permissions";
export default async function PermissionList() {
  const t = await getAdminT();

  return (
    <section className="min-w-0 space-y-5">
      <header className="rounded-2xl border admin-page-hero p-6">
        <h1 className="text-3xl font-semibold">{t("nav.permissions")}</h1>
        <p className="mt-2 text-sm text-neutral-600">{t("system.permissionInfo")}</p>
      </header>
      <Suspense
        fallback={
          <div aria-busy="true" className="grid gap-4 rounded-xl border border-neutral-200 p-6">
            {permissions.map((p) => (
              <Bar key={p.key} width="100%" height={48} />
            ))}
          </div>
        }
      >
        <PermissionRows />
      </Suspense>
    </section>
  );
}
async function PermissionRows() {
  await requireOwner("/admin/system/permissions");
  const t = await getAdminT();
  return (
    <dl className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white px-6">
      {permissions.map((p) => (
        <div
          className="grid gap-2 py-4 text-sm wrap-anywhere lg:grid-cols-[160px_1fr_210px]"
          key={p.key}
        >
          <dt className="font-semibold">
            <span className="block text-xs font-normal text-neutral-500">
              {t(
                (
                  {
                    运营总览: "nav.overview",
                    商品管理: "nav.products",
                    订单管理: "nav.orders",
                    客户管理: "nav.customers",
                    运营配置: "nav.operations",
                    系统管理: "nav.system",
                  } as const
                )[p.group],
              )}
            </span>
            {t(`permission.${p.key}`)}
          </dt>
          <dd>
            {t(`permissionDescription.${p.key}`)}
            {p.requires && (
              <small className="block text-neutral-500">
                {t("system.requires", { name: t(`permission.${p.requires}`) })}
              </small>
            )}
          </dd>
          <dd className="text-sm text-neutral-500">{p.key}</dd>
        </div>
      ))}
    </dl>
  );
}
