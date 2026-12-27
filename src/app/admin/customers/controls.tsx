"use client";
import { AdminQueryField } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { useRef } from "react";
import Form from "next/form";
import type { CustomerView } from "@/modules/admin/customers";
export function CustomerSearch({ view }: { view: CustomerView }) {
  const t = useAdminT();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Form
      action="/admin/customers"
      scroll={false}
      className="flex w-full max-w-[300px] items-center gap-2"
    >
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
    </Form>
  );
}
