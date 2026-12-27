"use client";
import { AdminQueryField, AdminQueryActions } from "@/components/admin/search-icon";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import Form from "next/form";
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
      <AdminQueryField
        inputRef={input}
        query={view.keyword}
        placeholder={t("order.search")}
        maxLength={100}
      />
      <AdminQueryActions
        inputRef={input}
        onReset={() => {
          setResetVersion((value) => value + 1);
          router.push("/admin/orders", { scroll: false });
        }}
      />
    </Form>
  );
}
