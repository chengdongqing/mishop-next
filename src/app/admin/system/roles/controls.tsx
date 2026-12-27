"use client";
import { AdminQueryField, AdminQueryActions } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { AdminRowAction } from "@/components/admin/row-actions";
import { TrashIcon } from "@heroicons/react/24/outline";
import AdminModal from "@/components/admin/admin-modal";
import { mutateRole } from "./actions";
const path = "/admin/system/roles";
export function RoleFilters({ q }: { q: string }) {
  const t = useAdminT();
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action={path} scroll={false} className="flex items-center gap-3">
      <AdminQueryField
        inputRef={input}
        query={q}
        placeholder={t("system.roleSearch")}
        maxLength={64}
      />
      <AdminQueryActions inputRef={input} onReset={() => router.push(path, { scroll: false })} />
    </Form>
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
      <AdminRowAction
        danger
        label={assigned ? t("system.roleAssigned") : t("system.deleteRole")}
        icon={<TrashIcon className="size-[18px]" />}
        disabled={assigned || pending}

        onClick={() => {
          setError("");
          setOpen(true);
        }}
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
