"use client";
import PageState from "@/components/layout/page-state";
import { useAdminT } from "@/i18n/admin/client";
import Button from "@/components/ui/button";

export default function PageError({ reset }: { reset: () => void }) {
  const t = useAdminT();
  return (
    <PageState title={t("common.pageError")} description={t("common.pageErrorDescription")}>
      <Button onClick={() => reset()}>{t("common.reload")}</Button>
    </PageState>
  );
}
