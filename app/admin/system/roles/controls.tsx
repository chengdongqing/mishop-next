"use client";
import { AdminNativeSearchField } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import Form from "next/form";
import { useRouter } from "next/navigation";
import { useRef, useState, useTransition } from "react";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import AdminModal from "@/components/admin/admin-modal";
import Pagination from "@/components/ui/pagination";
import { mutateRole } from "./actions";
const path = "/admin/system/roles";
export function RoleFilters({ q }: { q: string }) {
  const t = useAdminT();
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action={path} scroll={false} className="flex items-center gap-3">
      <AdminNativeSearchField
        submitLabel={t("common.search")}
        className="flex flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-primary"
      >
        <MagnifyingGlassIcon aria-hidden className="size-5 text-neutral-500" />
        <input
          key={q}
          ref={input}
          name="q"
          maxLength={64}
          defaultValue={q}
          placeholder={t("system.roleSearch")}
          aria-label={t("system.roleSearch")}
          className="flex-1 outline-none"
        />
      </AdminNativeSearchField>
      <Button type="submit" className="admin-search-external-submit w-auto px-5">
        {t("common.search")}
      </Button>
      <Button
        type="button"
        outlined
        gray
        className="w-auto px-5"
        onClick={() => {
          if (input.current) {
            input.current.value = "";
            input.current.focus();
          }
          router.push(path, { scroll: false });
        }}
      >
        {t("common.reset")}
      </Button>
    </Form>
  );
}
export function RolePagination({
  q,
  total,
  current,
  size,
}: {
  q: string;
  total: number;
  current: number;
  size: number;
}) {
  const router = useRouter();
  return (
    <Pagination
      compact
      showTotal
      current={current}
      totalSize={total}
      pageSize={size}
      onChange={(page) =>
        router.push(path + "?" + new URLSearchParams({ q, page: String(page) }), { scroll: false })
      }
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
