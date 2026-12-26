"use client";
import { useAdminT } from "@/i18n/admin/client";

import clsx from "clsx";
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { PropsWithChildren } from "react";

export default function MainCard({ children }: PropsWithChildren) {
  return (
    <main
      id="auth-main"
      tabIndex={-1}
      className={"w-full min-w-0 rounded-sm p-5 sm:p-[40px_45px] sm:shadow-[var(--shadow-panel)] dark:bg-[#242424]"}
    >
      <PanelTab />
      <div className={"px-0.5 pt-5"}>{children}</div>
    </main>
  );
}

function PanelTab() {
  const t = useAdminT();
  const pathname = usePathname();
  const isFirst = pathname.includes("signin");
  const searchParams = useSearchParams();

  return (
    <div className={"relative mb-3.5 flex flex-wrap gap-x-5 gap-y-2"}>
      <TabItem active={isFirst} href={`/auth/signin?${searchParams.toString()}`}>
        {t("auth.login")}
      </TabItem>
      <TabItem active={!isFirst} href={`/auth/signup?${searchParams.toString()}`}>
        {t("auth.register")}
      </TabItem>
    </div>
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
          ? "dark:text-[#ddd] border-b-4 border-primary rounded-sm"
          : "text-[var(--color-text-muted)] border-b-4 border-transparent",
      )}
      style={{ textShadow: active ? "0 0 .25px #333" : undefined }}
    >
      {children}
    </Link>
  );
}
