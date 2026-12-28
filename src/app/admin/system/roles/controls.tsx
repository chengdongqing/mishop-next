"use client";
import { CollectionSearch } from "@/components/admin/collection-search";
import { useAdminT } from "@/i18n/admin/client";
import { useState, useTransition } from "react";
import AdminMoreActions from "@/components/admin/more-actions";
import { TrashIcon } from "@heroicons/react/24/outline";
import AdminModal from "@/components/admin/admin-modal";
import { mutateRole } from "./actions";
const path = "/admin/system/roles";
export function RoleFilters({ q }: { q: string }) {
  const t = useAdminT();
  return (
    <CollectionSearch
      query={q}
      placeholder={t("system.roleSearch")}
      maxLength={64}
      href={(keyword) => (keyword ? path + "?" + new URLSearchParams({ q: keyword }) : path)}
    />
  );
}
export function DeleteRole({
  id,
  name,
  revision,
  assigned,
}: {
  id: number;
  name: string;
  revision: number;
  assigned: boolean;
}) {
  const t = useAdminT();
  const [pending, start] = useTransition();
  const [open, setOpen] = useState(false);
  const [error, setError] = useState("");
  return (
    <>
      <AdminMoreActions
        disabled={pending}
        items={[
          {
            key: "delete",
            danger: true,
            disabled: assigned,
            label: assigned ? t("system.roleAssigned") : t("system.deleteRole"),
            icon: <TrashIcon className="size-4 shrink-0" aria-hidden />,
            onClick: () => {
              setError("");
              setOpen(true);
            },
          },
        ]}
      />
      <AdminModal
        open={open}
        title={t("system.deleteRole")}
        okText={t("common.delete")}
        okButtonProps={{ danger: true }}
        maskClosable={false}
        confirmLoading={pending}
        width={420}
        onCancel={() => setOpen(false)}
        onOk={() => {
          if (assigned || pending) return;
          setError("");
          start(async () => {
            try {
              const result = await mutateRole({ action: "delete", id, revision });
              if (!result.ok) setError(result.error);
              else setOpen(false);
            } catch {
              setError(t("system.deleteUnconfirmed"));
            }
          });
        }}
      >
        <p>{t("system.deleteConfirm", { name })}</p>
        {error && (
          <p role="alert" className="mt-2 text-sm text-red-700">
            {error}
          </p>
        )}
      </AdminModal>
    </>
  );
}
