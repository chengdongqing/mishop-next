"use client";

import { CollectionSearch } from "@/components/admin/collection-search";
import { useAdminT } from "@/i18n/admin/client";
import type { CustomerView } from "@/modules/admin/customers";
import { customerUrl } from "./query";

export function CustomerSearch({ view }: { view: CustomerView }) {
  const t = useAdminT();
  return (
    <CollectionSearch
      query={view.keyword}
      placeholder={t("catalog.searchCustomer")}
      maxLength={80}
      label={t("catalog.searchCustomerA11y")}
      href={(keyword) => customerUrl(1, { ...view, keyword })}
    />
  );
}
