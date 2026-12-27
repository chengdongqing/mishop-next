"use client";
import { RoutePagination } from "@/components/ui/pagination";
import { useAdminT } from "@/i18n/admin/client";
import { ButtonLink } from "@/components/ui/button";

import { administratorUrl } from "./query";

import type { AdministratorSearch } from "@/modules/admin/administrators";
import { permissions, type Permissions } from "@/modules/admin/admin-permissions";
type Admin = { id: number; name: string; email: string | null } & Permissions & {
    canManageAdministrators: boolean;
    enabled: boolean;
    roleNames: string[];
  };
export default function AdministratorManager({
  rows,
  actorId,
  total,
  current,
  size,
  view,
}: {
  rows: Admin[];
  actorId: number;
  total: number;
  current: number;
  size: number;
  view: AdministratorSearch;
}) {
  const t = useAdminT();
  return (
    <>
      {!rows.length && (
        <p className="py-10 text-center text-neutral-500 text-sm">{t("system.emptyAdmins")}</p>
      )}
      {rows.map((row) => (
        <div key={row.id} className="border-b border-neutral-100 p-5 last:border-0">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="wrap-anywhere font-medium">
                {row.name || t("system.unnamed")}
                {!row.canManageAdministrators && (
                  <span className="ms-2 text-xs font-normal text-neutral-500">
                    {row.roleNames.join(" · ") || t("header.customRole")}
                  </span>
                )}{" "}
                {actorId === row.id && (
                  <span className="wrap-anywhere text-xs text-neutral-500">
                    {t("system.current")}
                  </span>
                )}
              </p>
              <p className="wrap-anywhere text-xs text-neutral-500">
                <span dir="ltr">{row.email ?? t("catalog.notLinked")}</span> · #{row.id} ·{" "}
                {row.enabled ? t("system.enabled") : t("system.disabled")}
              </p>
            </div>
            {row.canManageAdministrators ? (
              <span className="rounded bg-orange-50 px-3 py-1 text-xs font-medium text-orange-800">
                {t("system.owner")}
              </span>
            ) : (
              <div className="flex flex-wrap gap-2">
                <ButtonLink
                  outlined
                  size="small"
                  className="w-auto px-3"
                  href={`/admin/system/admins/${row.id}`}
                  scroll={false}
                >
                  {t("system.editPermission")}
                </ButtonLink>
                <ButtonLink
                  outlined
                  gray
                  size="small"
                  className="w-auto px-3"
                  href={`/admin/system/admins/${row.id}?mode=remove`}
                  scroll={false}
                >
                  {t("system.removeAdmin")}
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
                  aria-label={t(`permission.${p.key}`)}
                  className="rounded bg-neutral-100 px-2 py-1 text-xs text-neutral-700"
                >
                  {t(`permission.${p.key}`)}
                </span>
              ))}
            {row.canManageAdministrators && (
              <span className="rounded bg-orange-50 px-2 py-1 text-xs text-orange-800">
                {t("system.managePermission")}
              </span>
            )}
            {!row.canManageAdministrators && !permissions.some((p) => row[p.key]) && (
              <span className="wrap-anywhere text-xs text-neutral-500">
                {t("system.noneConfigured")}
              </span>
            )}
          </div>
        </div>
      ))}
      <div className="flex justify-end px-5 py-4">
        <RoutePagination
          compact
          showTotal
          current={current}
          total={total}
          pageSize={size}
          href={administratorUrl(2, view)}
        />
      </div>
    </>
  );
}
