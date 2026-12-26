"use client";
import { AdminNativeSearchField } from "@/components/admin/search-icon";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
import { MagnifyingGlassIcon } from "@heroicons/react/24/outline";
import Button from "@/components/ui/button";
import Pagination from "@/components/ui/pagination";
import type { AdminOrderSearch } from "@/modules/admin/orders";
import { orderUrl } from "./query";
import CustomerPicker from "./customer-picker";
import { useAdminT } from "@/i18n/admin/client";
import type { CustomerOption } from "@/modules/admin/customers";

export function OrderSearch({
  view,
  canSearchCustomers,
  selectedCustomer,
}: {
  view: AdminOrderSearch;
  canSearchCustomers: boolean;
  selectedCustomer?: CustomerOption;
}) {
  const t = useAdminT();
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [resetVersion, setResetVersion] = useState(0);
  return (
    <Form action="/admin/orders" scroll={false} className="flex flex-wrap items-center gap-3">
      {view.status && <input type="hidden" name="status" value={view.status} />}
      {view.customer && <input type="hidden" name="customer" value={view.customer} />}
      {canSearchCustomers && (
        <CustomerPicker
          key={String(view.customer) + ":" + resetVersion}
          selected={selectedCustomer}
          selectedId={view.customer}
          onSelect={(customer) =>
            router.push(
              orderUrl(1, {
                ...view,
                customer: customer?.id,
                keyword: input.current?.value.trim() ?? view.keyword,
              }),
              { scroll: false },
            )
          }
        />
      )}
      <input type="hidden" name="sort" value={view.sort} />
      <input type="hidden" name="dir" value={view.direction} />
      <AdminNativeSearchField
        submitLabel={t("common.search")}
        className="flex min-w-0 flex-1 items-center gap-2 rounded-lg border border-neutral-300 px-3 py-2.5 focus-within:border-[var(--color-focus)] focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--color-focus)]"
      >
        <MagnifyingGlassIcon className="size-5 shrink-0 text-neutral-500" aria-hidden="true" />
        <span className="sr-only">{t("order.search")}</span>
        <input
          ref={input}
          key={view.keyword}
          name="q"
          defaultValue={view.keyword}
          maxLength={100}
          autoComplete="off"
          placeholder={t("order.search")}
          className="min-w-0 flex-1 bg-transparent outline-none"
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
          setResetVersion((value) => value + 1);
          router.push("/admin/orders", { scroll: false });
        }}
      >
        {t("common.reset")}
      </Button>
    </Form>
  );
}

export function OrderPagination({
  current,
  total,
  size,
  view,
}: {
  current: number;
  total: number;
  size: number;
  view: AdminOrderSearch;
}) {
  const router = useRouter();
  return (
    <Pagination
      current={current}
      totalSize={total}
      pageSize={size}
      showTotal
      compact
      onChange={(page) => router.push(orderUrl(page, view), { scroll: false })}
    />
  );
}
