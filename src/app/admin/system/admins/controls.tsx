"use client";
import { AdminQueryField, AdminQueryActions } from "@/components/admin/search-icon";
import AdminSelect from "@/components/admin/admin-select";
import { useAdminT } from "@/i18n/admin/client";
import Form from "next/form";
import { useRef } from "react";
import { useRouter } from "next/navigation";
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
      <AdminQueryField
        inputRef={input}
        query={view.keyword}
        placeholder={t("system.adminFilters.placeholder")}
        maxLength={100}
        label={t("system.adminFilters.search")}
      />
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
      <AdminQueryActions
        inputRef={input}
        onReset={() => router.push("/admin/system/admins", { scroll: false })}
      />
    </Form>
  );
}
