"use client";
import { AdminQueryField, AdminQueryActions } from "@/components/admin/search-icon";
import { useRef } from "react";
import Form from "next/form";
import { useRouter } from "next/navigation";
import type { AfterSaleSearch } from "@/modules/after-sales/service";
import { useAdminT } from "@/i18n/admin/client";
import { afterSaleUrl } from "./query";
export function AfterSaleSearch({ view }: { view: AfterSaleSearch }) {
  const t = useAdminT();
  const router = useRouter(),
    input = useRef<HTMLInputElement>(null);
  return (
    <Form action="/admin/after-sales" scroll={false} className="flex gap-3">
      {view.state && <input type="hidden" name="state" value={view.state} />}
      {view.orderId && <input type="hidden" name="orderId" value={view.orderId} />}
      <AdminQueryField
        inputRef={input}
        query={view.keyword}
        placeholder={t("order.afterSaleSearchPlaceholder")}
        maxLength={100}
        label={t("order.afterSaleSearchA11y")}
      />
      <AdminQueryActions
        inputRef={input}
        onReset={() =>
          router.push(afterSaleUrl(1, { keyword: "", orderId: view.orderId }), { scroll: false })
        }
      />
    </Form>
  );
}
