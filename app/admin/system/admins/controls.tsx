"use client";
import { AdminNativeSearchField } from "@/components/admin/search-icon";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import Form from "next/form";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import { permissions } from "@/modules/admin/admin-permissions";
import type { AdministratorSearch } from "@/modules/admin/administrators";
import { administratorUrl } from "./query";
export function AdministratorFilters({ view }: { view: AdministratorSearch }) {
  const t = useAdminT();
  const input = useRef<HTMLInputElement>(null),
    router = useRouter();
  return (
    <Form
      action="/admin/system/admins"
      scroll={false}
      className="flex flex-wrap items-center gap-3"
    >
      <AdminNativeSearchField
        submitLabel={t("common.search")}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]"
      >
        <MagnifyingGlassIcon className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
        <input
          ref={input}
          key={view.keyword}
          name="q"
          aria-label={t("system.adminFilters.search")}
          defaultValue={view.keyword}
          placeholder={t("system.adminFilters.placeholder")}
          maxLength={100}
          className="min-w-0 flex-1 bg-transparent outline-none"
        />
      </AdminNativeSearchField>
      <AdminSelect
        label={t("system.adminFilters.permission")}
        style={{ minWidth: 150 }}
        size="large"
        key={view.permission ?? ""}
        value={view.permission ?? ""}
        onChange={(permission) =>
          router.push(
            administratorUrl(1, {
              keyword: input.current?.value.trim() ?? view.keyword,
              permission: (permission as AdministratorSearch["permission"]) || undefined,
            }),
            { scroll: false },
          )
        }
        name="permission"
        options={[
          { value: "", label: t("system.adminFilters.all") },
          { value: "owner", label: t("header.owner") },
          ...permissions.map((p) => ({ value: p.key, label: t(`permission.${p.key}`) })),
        ]}
      />
      <Button type="submit" className="admin-search-external-submit w-auto rounded-lg px-5">
        {t("common.search")}
      </Button>
      <Button
        type="button"
        outlined
        gray
        className="w-auto rounded-lg px-4"
        onClick={() => {
          if (input.current) {
            input.current.value = "";
            input.current.focus();
          }
          router.push("/admin/system/admins", { scroll: false });
        }}
      >
        {t("common.reset")}
      </Button>
    </Form>
  );
}
export function AdministratorPagination({
  current,
  total,
  size,
  view,
}: {
  current: number;
  total: number;
  size: number;
  view: AdministratorSearch;
}) {
  const router = useRouter();
  return (
    <Pagination
      current={current}
      totalSize={total}
      pageSize={size}
      compact
      showTotal
      onChange={(page) => router.push(administratorUrl(page, view), { scroll: false })}
    />
  );
}
