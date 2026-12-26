"use client";
import { AdminNativeSearchField } from "@/components/admin/search-icon";
import { useAdminT } from "@/i18n/admin/client";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import type { CustomerView } from "@/modules/admin/customers";
import { customerUrl } from "./query";
export function CustomerSearch({ view }: { view: CustomerView }) {
  const t = useAdminT();
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action="/admin/customers" scroll={false} className="flex items-center gap-3">
      <input type="hidden" name="filter" value={view.filter} />
      <input type="hidden" name="sort" value={view.sort} />
      <input type="hidden" name="dir" value={view.direction} />
      <AdminNativeSearchField
        submitLabel={t("common.search")}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]"
      >
        <MagnifyingGlassIcon className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
        <span className="sr-only">{t("catalog.searchCustomerA11y")}</span>
        <input
          ref={input}
          key={view.keyword}
          name="q"
          defaultValue={view.keyword}
          maxLength={80}
          placeholder={t("catalog.searchCustomer")}
          className="min-w-0 flex-1 outline-none"
          autoComplete="off"
        />
      </AdminNativeSearchField>
      <Button
        type="submit"
        className="admin-search-external-submit w-auto rounded-lg px-5 font-semibold"
      >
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
          router.push("/admin/customers", { scroll: false });
        }}
      >
        {t("common.reset")}
      </Button>
    </Form>
  );
}
export function CustomerPagination({
  current,
  total,
  size,
  view,
}: {
  current: number;
  total: number;
  size: number;
  view: CustomerView;
}) {
  const router = useRouter();
  return (
    <Pagination
      current={current}
      totalSize={total}
      pageSize={size}
      compact
      showTotal
      onChange={(page) => router.push(customerUrl(page, view), { scroll: false })}
    />
  );
}
