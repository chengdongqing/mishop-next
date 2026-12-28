"use client";

import { TrashIcon } from "@heroicons/react/24/outline";
import { RoutePagination } from "@/components/ui/pagination";
import { useEffect, useState } from "react";
import { FormTextarea } from "@/components/ui/form-fields";
import AdminModal from "@/components/admin/admin-modal";
import { updateAdministrator } from "./actions";
import { CollectionSearch, useCollectionNavigation } from "@/components/admin/collection-search";
import AdminMoreActions from "@/components/admin/more-actions";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import { permissions, type Permissions } from "@/modules/admin/admin-permissions";
import type { AdministratorSearch } from "@/modules/admin/administrators";
import { administratorUrl } from "./query";

export function AdministratorFilters({ view }: { view: AdministratorSearch }) {
  const t = useAdminT();
  const navigate = useCollectionNavigation();
  return (
    <>
      <CollectionSearch
        query={view.keyword}
        placeholder={t("system.adminFilters.placeholder")}
        maxLength={100}
        label={t("system.adminFilters.search")}
        href={(keyword) => administratorUrl(1, { ...view, keyword })}
      />
      <AdminSelect
        label={t("system.adminFilters.permission")}
        style={{ width: 180, maxWidth: "100%" }}
        size="large"
        value={view.permission ?? ""}
        onChange={(permission) =>
          navigate(
            administratorUrl(1, {
              ...view,
              permission: (permission as AdministratorSearch["permission"]) || undefined,
            }),
          )
        }
        options={[
          { value: "", label: t("system.adminFilters.all") },
          { value: "owner", label: t("header.owner") },
          ...permissions.map((p) => ({ value: p.key, label: t(`permission.${p.key}`) })),
        ]}
      />
    </>
  );
}

export function AdministratorMoreActions({
  id,
  name,
  previous,
  roleIds,
}: {
  id: number;
  name: string;
  previous: Permissions;
  roleIds: number[];
}) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const valid = reason.trim().length >= 2;
  return (
    <>
      <AdminMoreActions
        items={[
          {
            key: "remove",
            danger: true,
            label: t("system.removeAdmin"),
            icon: <TrashIcon className="size-4 shrink-0" aria-hidden />,
            onClick: () => {
              setError("");
              setReason("");
              setOpen(true);
            },
          },
        ]}
      />
      <AdminModal
        open={open}
        title={t("system.removeConfirm")}
        width={460}
        maskClosable={false}
        okText={t("system.confirmRemove")}
        okButtonProps={{ danger: true, disabled: !valid }}
        onCancel={() => setOpen(false)}
        onOk={async () => {
          if (!valid) return;
          setError("");
          const result = await updateAdministrator({
            targetId: id,
            previous,
            previousRoleIds: roleIds,
            next: null,
            roleIds: [],
            reason: reason.trim(),
          });
          if (!result.ok) {
            setError(result.error);
            return;
          }
          setOpen(false);
        }}
      >
        <p className="wrap-anywhere font-semibold">
          <bdi>{name}</bdi> · <bdi>#{id}</bdi>
        </p>
        <p className="mt-2">{t("system.removeInfo")}</p>
        <label className="mt-4 block">
          {t("system.removeReason")}
          <FormTextarea
            required
            minLength={2}
            maxLength={240}
            rows={3}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder={t("system.removePlaceholder")}
            className="mt-2 block w-full"
          />
        </label>
        {error && (
          <p role="alert" className="mt-2 text-red-600">
            {error}
          </p>
        )}
      </AdminModal>
    </>
  );
}

export function AdministratorPagination({
  requested,
  current,
  total,
  size,
  view,
}: {
  requested: number;
  current: number;
  total: number;
  size: number;
  view: AdministratorSearch;
}) {
  // The list query already clamps an emptied last page. Keep its URL in sync without refetching.
  useEffect(() => {
    if (current === requested) return;
    const url = new URL(window.location.href);
    if (Number(url.searchParams.get("page")) !== requested) return;
    if (current === 1) url.searchParams.delete("page");
    else url.searchParams.set("page", String(current));
    window.history.replaceState(null, "", url);
  }, [current, requested]);
  return (
    <RoutePagination
      compact
      showTotal
      current={current}
      total={total}
      pageSize={size}
      href={administratorUrl(2, view)}
    />
  );
}
