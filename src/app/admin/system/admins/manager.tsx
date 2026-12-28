import { AdministratorMoreActions } from "./controls";
import { PencilSquareIcon } from "@heroicons/react/24/outline";
import { CollectionRows } from "@/components/admin/collection-loading";
import { AdminRowAction, AdminRowActions } from "@/components/admin/row-actions";
import { getAdminT } from "@/i18n/admin/server";
import { permissions, type Permissions } from "@/modules/admin/admin-permissions";
import type { readAdministratorList } from "@/modules/admin/administrators";

export default async function AdministratorRows({
  result,
}: {
  result: ReturnType<typeof readAdministratorList>;
}) {
  const [{ rows, actorId }, t] = await Promise.all([result, getAdminT()]);
  return (
    <CollectionRows columns={5} count={rows.length} imageColumn={-1}>
      {rows.map((row) => {
        const labels = permissions.filter((p) => row[p.key]).map((p) => t(`permission.${p.key}`));
        if (row.canManageAdministrators) labels.push(t("system.managePermission"));
        const previous = Object.fromEntries(
          permissions.map(({ key }) => [key, row[key] === true]),
        ) as Permissions;
        const href = `/admin/system/admins/${row.id}`;
        return (
          <tr key={row.id}>
            <th scope="row" className="wrap-anywhere p-4 text-start font-normal">
              <p className="font-semibold">
                <bdi>{row.name || t("system.unnamed")}</bdi>
                {actorId === row.id && (
                  <span className="ms-1 text-xs font-normal text-neutral-500">
                    {t("system.current")}
                  </span>
                )}
              </p>
              <p className="mt-1 text-xs text-neutral-500">
                <bdi>#{row.id}</bdi> · <bdi>{row.email ?? t("catalog.notLinked")}</bdi>
              </p>
            </th>
            <td className="wrap-anywhere px-2 py-4 text-start">
              {row.canManageAdministrators ? (
                <span className="text-xs font-medium text-[var(--action-text)]">
                  {t("system.owner")}
                </span>
              ) : (
                row.roleNames.join(" · ") || t("header.customRole")
              )}
            </td>
            <td className="px-2 py-4 text-start text-xs text-neutral-600">
              {labels.length > 3 ? (
                <details>
                  <summary className="cursor-pointer text-[var(--action-text)]">
                    {labels.length} · {labels.slice(0, 2).join(" · ")} {t("system.itemsMore")}
                  </summary>
                  <p className="mt-2 leading-5">{labels.join(" · ")}</p>
                </details>
              ) : (
                labels.join(" · ") || t("system.noneConfigured")
              )}
            </td>
            <td className="px-2 text-xs">
              {row.enabled ? t("system.enabled") : t("system.disabled")}
            </td>
            <td className="px-2">
              {row.canManageAdministrators || row.id === actorId ? (
                "—"
              ) : (
                <AdminRowActions>
                  <AdminRowAction
                    label={t("system.editPermission")}
                    href={href}
                    icon={<PencilSquareIcon className="size-[18px]" />}
                  />
                  <AdministratorMoreActions
                    id={row.id}
                    name={row.name || t("system.unnamed")}
                    previous={previous}
                    roleIds={row.roleIds}
                  />
                </AdminRowActions>
              )}
            </td>
          </tr>
        );
      })}
      {!rows.length && (
        <tr>
          <td colSpan={5} className="py-16 text-neutral-500">
            {t("system.emptyAdmins")}
          </td>
        </tr>
      )}
    </CollectionRows>
  );
}
