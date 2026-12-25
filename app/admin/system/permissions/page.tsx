import { getAdminT } from "@/i18n/admin/server";
import { requireOwner } from "@/modules/admin/administrators";
import { permissions } from "@/modules/admin/admin-permissions";
export default async function PermissionList() {
  const t = await getAdminT();
  await requireOwner("/admin/system/permissions");
  return (
    <section>
      <h1 className="text-3xl font-semibold">{t("nav.permissions")}</h1>
      <p className="my-5 text-neutral-600">{t("system.permissionInfo")}</p>
      <dl className="divide-y divide-neutral-100 rounded-xl border border-neutral-200 bg-white px-6">
        {permissions.map((p) => (
          <div className="grid grid-cols-[160px_1fr_210px] py-4" key={p.key}>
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
    </section>
  );
}
