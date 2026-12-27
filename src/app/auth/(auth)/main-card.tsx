"use client";
import { useAdminT } from "@/i18n/admin/client";

import clsx from "clsx";
import SegmentedControl from "@/components/ui/segmented-control";
import { PublicLink as Link } from "@/contexts/public-route-locale";
import { usePathname, useSearchParams } from "next/navigation";
import { PropsWithChildren, Suspense } from "react";

export default function MainCard({ children }: PropsWithChildren) {
  return (
    <main
      id="auth-main"
      tabIndex={-1}
      className={
        "w-full min-w-0 rounded-sm p-5 sm:p-[40px_45px] sm:shadow-[var(--shadow-panel)] dark:bg-[var(--color-bg-secondary)]"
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
  const isFirst = pathname.includes("signin");

  return (
    <SegmentedControl data-auth-tabs className={"relative mb-3.5 flex flex-wrap gap-x-5 gap-y-2"}>
      <TabItem active={isFirst} href={`/auth/signin?${query}`}>
        {t("auth.login")}
      </TabItem>
      <TabItem active={!isFirst} href={`/auth/signup?${query}`}>
        {t("auth.register")}
      </TabItem>
    </SegmentedControl>
  );
}

function TabItem({ children, href, active }: PropsWithChildren<{ href: string; active: boolean }>) {
  return (
    <Link
      aria-current={active ? "page" : undefined}
      replace
      href={href}
      className={clsx(
        "pb-1 text-[22px] duration-200",
        active
          ? "text-[var(--color-text-primary)] border-b-4 border-primary rounded-sm"
          : "text-[var(--color-text-muted)] border-b-4 border-transparent",
      )}
      style={{ textShadow: active ? "0 0 .25px #333" : undefined }}
    >
      {children}
    </Link>
  );
}
