"use client";
import { AdminQueryField, AdminQueryActions } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
import type { CustomerView } from "@/modules/admin/customers";
export function CustomerSearch({ view }: { view: CustomerView }) {
  const t = useAdminT();
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action="/admin/customers" scroll={false} className="flex items-center gap-3">
      <input type="hidden" name="filter" value={view.filter} />
      <input type="hidden" name="sort" value={view.sort} />
      <input type="hidden" name="dir" value={view.direction} />
      <AdminQueryField
        inputRef={input}
        query={view.keyword}
        placeholder={t("catalog.searchCustomer")}
        maxLength={80}
        label={t("catalog.searchCustomerA11y")}
      />
      <AdminQueryActions
        inputRef={input}
        onReset={() => router.push("/admin/customers", { scroll: false })}
      />
    </Form>
  );
}
