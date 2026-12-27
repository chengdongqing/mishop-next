"use client";
import { useShopT } from "@/i18n/shop/client";

import Breadcrumb from "@/components/ui/breadcrumb";
import clsx from "clsx";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HTMLAttributeAnchorTarget, PropsWithChildren, ReactNode } from "react";

export default function UserLayout({
  children,
  label,
  title,
  extra,
}: PropsWithChildren<{
  label: string;
  title?: ReactNode;
  extra?: ReactNode;
}>) {
  return (
    <>
      <Breadcrumb value={label} />
      <div data-shop-user-layout className="bg-primary">
        <div className={"w-primary flex gap-x-3.5 pb-[40]"}>
          <NavBar />
          <section className={"shop-panel flex min-w-0 flex-1 flex-col p-8"}>
            {!!title && <UserPanelHeading title={title} extra={extra} />}
            {children}
          </section>
        </div>
      </div>
    </>
  );
}

export function UserPanelHeading({ title, extra }: { title: ReactNode; extra?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-baseline gap-3 text-[var(--color-text-muted)]">
      <h2 className="shop-heading">{title}</h2>
      {!!extra && <span className="text-xs">{extra}</span>}
    </header>
  );
}

export function Empty({ children }: PropsWithChildren) {
  return (
    <div
      className={
        "flex min-h-48 flex-1 items-center justify-center py-12 text-base text-[var(--color-text-secondary)]"
      }
    >
      {children}
    </div>
  );
}

function NavBar() {
  const t = useShopT();
  return (
    <nav
      data-shop-user-nav
      className="shop-panel sticky top-4 flex max-h-[calc(100dvh-2rem)] w-[234px] shrink-0 self-start flex-col gap-4 overflow-y-auto p-4"
    >
      <dl>
        <DT>{t("shopHome.orderCenter")}</DT>
        <DD href={"/orders"}>{t("shopHome.myOrders")}</DD>
        <DD href={"/orders/reviews"}>{t("shopHome.reviewOrders")}</DD>
      </dl>
      <dl>
        <DT>{t("shopHome.accountCenter")}</DT>
        <DD href={"/user"}>{t("shopHome.myAccount")}</DD>
        <DD href={"/user/favorites"}>{t("shopHome.favorites")}</DD>
        <DD href={"/user/addresses"}>{t("shopHome.shippingAddresses")}</DD>
      </dl>
      <dl>
        <DT>{t("shopHome.accountManagement")}</DT>
        <DD href={"/account/profile"} target={"_blank"}>
          {t("shopHome.personalInfo")}
        </DD>
        <DD href={"/account?action=password"} target={"_blank"}>
          {t("shopHome.changePassword")}
        </DD>
        <DD href={"/account/privacy?action=delete"} target={"_blank"}>
          {t("shopHome.deleteAccount")}
        </DD>
      </dl>
    </nav>
  );
}

function DT({ children }: PropsWithChildren) {
  return (
    <dt className={"px-3 pb-2 text-sm font-semibold text-[var(--color-text-secondary)]"}>
      {children}
    </dt>
  );
}

function DD({
  children,
  href,
  target,
}: PropsWithChildren<{ href: string; target?: HTMLAttributeAnchorTarget }>) {
  const pathname = usePathname();
  const isActive =
    pathname === href ||
    (href === "/orders" && /^\/orders\/[1-9]\d*$/.test(pathname)) ||
    (href === "/orders/reviews" && pathname.startsWith("/orders/reviews/"));

  return (
    <dd
      className={clsx(
        "shop-option duration-200 hover:bg-[var(--shop-surface-soft)]",
        isActive
          ? "bg-[var(--shop-selection-surface)] text-primary font-medium"
          : "text-[var(--color-text-muted)]",
      )}
    >
      <Link
        className="block rounded-lg px-3 py-2.5"
        href={href}
        target={target}
        aria-current={isActive ? "page" : undefined}
      >
        {children}
      </Link>
    </dd>
  );
}
