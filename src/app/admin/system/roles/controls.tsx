"use client";
import { AdminQueryField, AdminQueryActions } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import Button from "@/components/ui/button";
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
      <Button
        type="button"
        size="small"
        outlined
        gray
        className="w-auto rounded-md px-3 enabled:!text-red-700"
        disabled={assigned || pending}
        title={assigned ? t("system.roleAssigned") : t("system.deleteRole")}
        onClick={() => {
          setError("");
          setOpen(true);
        }}
      >
        {t("common.delete")}
      </Button>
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
