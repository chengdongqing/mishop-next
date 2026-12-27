"use client";
import { AdminQueryField } from "@/components/admin/search-icon";
import { useRef } from "react";
import { useRouter } from "next/navigation";
import { useRouteLoading } from "@/components/ui/pagination/route-loading";
import Form from "next/form";
import type { AdminOrderSearch } from "@/modules/admin/orders";
import { orderUrl } from "./query";
import CustomerPicker from "./customer-picker";
import { useAdminT } from "@/i18n/admin/client";

export function OrderSearch({
  view,
  canSearchCustomers,
  selectedCustomer,
}: {
  view: AdminOrderSearch;
  canSearchCustomers: boolean;
  selectedCustomer?: React.ReactNode;
}) {
  const t = useAdminT();
  const router = useRouter();
  const routeLoading = useRouteLoading();
  const navigate = (href: string) => {
    const go = () => router.push(href, { scroll: false });
    if (routeLoading) routeLoading.start(go);
    else go();
  };
  const input = useRef<HTMLInputElement>(null);
  return (
    <Form
      action="/admin/orders"
      scroll={false}
      className="flex w-full max-w-[440px] flex-wrap items-center gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        navigate(orderUrl(1, { ...view, keyword: input.current?.value.trim() ?? "" }));
      }}
    >
      {view.status && <input type="hidden" name="status" value={view.status} />}
      {view.customer && <input type="hidden" name="customer" value={view.customer} />}
      {canSearchCustomers && (
        <CustomerPicker
          key={view.customer ?? 0}
          selected={selectedCustomer}
          selectedId={view.customer}
          onSelect={(customer) =>
            navigate(
              orderUrl(1, {
                ...view,
                customer: customer?.id,
                keyword: input.current?.value.trim() ?? view.keyword,
              }),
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
    </Form>
  );
}
