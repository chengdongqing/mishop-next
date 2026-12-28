"use client";
import { useAdminT } from "@/i18n/admin/client";

import { RouteSegmentedControl } from "@/components/ui/segmented-control";
import { usePublicHref } from "@/contexts/public-route-locale";
import { usePathname, useSearchParams } from "next/navigation";
import { PropsWithChildren, Suspense } from "react";

export default function MainCard({ children }: PropsWithChildren) {
  return (
    <main
      id="auth-main"
      tabIndex={-1}
      className={
        "relative w-full min-w-0 rounded-sm p-5 sm:p-[40px_45px] sm:shadow-[var(--shadow-panel)] dark:bg-[var(--color-bg-secondary)]"
      }
    >
      <Suspense fallback={<PanelTab query="" />}>
        <QueryPanelTab />
      </Suspense>
      <div className={"px-0.5 pt-5"}>{children}</div>
    </main>
  );
}

function QueryPanelTab() {
  return <PanelTab query={useSearchParams().toString()} />;
}

function PanelTab({ query }: { query: string }) {
  const t = useAdminT();
  const pathname = usePathname();
  const href = usePublicHref();
  const suffix = query ? `?${query}` : "";
  return (
    <RouteSegmentedControl
      label={`${t("auth.login")} / ${t("auth.register")}`}
      value={pathname.includes("signin") ? "signin" : "signup"}
      className="mb-3.5"
      replace
      options={[
        { value: "signin", label: t("auth.login"), href: href(`/auth/signin${suffix}`) },
        { value: "signup", label: t("auth.register"), href: href(`/auth/signup${suffix}`) },
      ]}
    />
  );
}
