"use client";
import { AdminQueryField } from "@/components/admin/search-icon";
import { useRef } from "react";
import Form from "next/form";
import type { AfterSaleSearch } from "@/modules/after-sales/service";
import { useAdminT } from "@/i18n/admin/client";
export function AfterSaleSearch({ view }: { view: AfterSaleSearch }) {
  const t = useAdminT();
  const input = useRef<HTMLInputElement>(null);
  return (
    <Form
      action="/admin/after-sales"
      scroll={false}
      className="flex w-full max-w-[300px] items-center gap-2"
    >
      {view.state && <input type="hidden" name="state" value={view.state} />}
      {view.orderId && <input type="hidden" name="orderId" value={view.orderId} />}
      <AdminQueryField
        inputRef={input}
        query={view.keyword}
        placeholder={t("order.afterSaleSearchPlaceholder")}
        maxLength={100}
        label={t("order.afterSaleSearchA11y")}
      />
    </Form>
  );
}
