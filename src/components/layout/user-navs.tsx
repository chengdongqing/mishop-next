"use client";

import { useShopT } from "@/i18n/shop/client";
import shopDialog from "@/components/ui/shop-dialog";
import { useUserInfo, useUserInfoStatus } from "@/contexts/user-info-context";
import { signOut } from "@/services/auth";
import { ChevronDownIcon } from "@heroicons/react/16/solid";
import { motion } from "motion/react";
import Link from "next/link";
import useAuthCallback from "@/hooks/useAuthCallback";
import { useId, useState } from "react";
import { NavItem, Sep } from "./navigation-items";

const menus = [
  {
    label: "shop.account" as const,
    href: "/user",
  },
  {
    label: "shop.reviews" as const,
    href: "/orders/reviews",
  },
  {
    label: "shop.favorites" as const,
    href: "/user/favorites",
  },
  {
    label: "shop.miAccount" as const,
    href: "/account",
    target: "_blank",
  },
];

export default function UserNavs({ isCartHeader }: { isCartHeader?: boolean }) {
  const userInfo = useUserInfo();
  const status = useUserInfoStatus();
  if (status === "pending")
    return (
      <li aria-busy="true" className="w-[110px] h-[40px] flex items-center justify-center">
        <span className="block w-16 h-2 rounded animate-pulse bg-current opacity-30" />
      </li>
    );

  return userInfo ? (
    <NavsWithSignIn isCartHeader={isCartHeader} />
  ) : (
    <NavsWithoutSignIn isCartHeader={isCartHeader} />
  );
}

function NavsWithSignIn({ isCartHeader }: { isCartHeader?: boolean }) {
  const t = useShopT();
  const [open, setOpen] = useState(false);
  const panelId = useId();
  const userInfo = useUserInfo()!;

  return (
    <>
      <li
        data-shop-account-menu
        className={"group relative z-11"}
        onFocus={() => setOpen(true)}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false);
        }}
        onKeyDown={(event) => {
          if (event.key === "Escape") {
            event.currentTarget.querySelector("a")?.focus();
            setOpen(false);
          }
        }}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={(event) => {
          if (!event.currentTarget.contains(document.activeElement)) setOpen(false);
        }}
      >
        <Link
          href="/user"
          data-shop-account-trigger
          aria-expanded={open}
          aria-controls={panelId}
          className={`relative z-13 block leading-[40px] group-hover:bg-[var(--color-bg)] group-hover:text-[var(--color-text-primary)] focus-visible:bg-[var(--color-bg)] focus-visible:text-[var(--color-text-primary)] ${isCartHeader ? "text-[var(--color-text-muted)]" : ""}`}
        >
          <span className={"hover:text-primary flex w-[110] items-center justify-center"}>
            <span className={"max-w-[80] text-ellipsis"} title={userInfo.name}>
              {userInfo.name}
            </span>
            <ChevronDownIcon className={"ms-1 w-4"} />
          </span>
        </Link>

        <motion.div
          id={panelId}
          data-shop-account-panel
          inert={!open}
          aria-hidden={!open}
          className={
            "absolute top-full right-0 left-0 z-12 overflow-hidden bg-[var(--color-bg)] text-center shadow-[0_2px_10px_rgba(0,0,0,0.15)]"
          }
          initial={{ height: 0 }}
          animate={{ height: open ? "auto" : 0 }}
          transition={{ duration: 0.2 }}
        >
          <ul className={"py-2"}>
            {(userInfo.canAccessAdmin
              ? [...menus, { label: "shop.enterAdmin" as const, href: "/admin", target: "_blank" }]
              : menus
            ).map((item) => (
              <li key={item.label}>
                <Link
                  href={item.href}
                  target={item.target}
                  rel={item.target === "_blank" ? "noopener noreferrer" : undefined}
                  className={
                    "hover:text-primary inline-block w-full cursor-pointer text-xs leading-[30px] text-[var(--color-text-primary)] duration-200 hover:bg-[var(--color-bg-secondary)]"
                  }
                >
                  {t(item.label)}
                </Link>
              </li>
            ))}
            <li>
              <button
                className={
                  "w-full cursor-pointer text-xs leading-[30px] text-[var(--color-text-primary)] duration-200 hover:bg-[var(--color-bg-secondary)] hover:text-[var(--color-error)]"
                }
                onClick={() => {
                  shopDialog.confirm(t("shop.confirmLogout"), {
                    async onOk() {
                      try {
                        await signOut();
                        window.location.reload();
                      } catch {
                        shopDialog.alert(t("shopHome.deviceRevokeFailed"));
                      }
                    },
                  });
                }}
              >
                {t("shop.logout")}
              </button>
            </li>
          </ul>
        </motion.div>
      </li>
      <Sep isCartHeader={isCartHeader} />
      <NavItem title={t("shop.orders")} href={"/orders"} isCartHeader={isCartHeader} />
    </>
  );
}

function NavsWithoutSignIn({ isCartHeader }: { isCartHeader?: boolean }) {
  const t = useShopT();
  const queryString = useAuthCallback();
  return (
    <>
      <NavItem
        title={t("shop.signin")}
        href={`/auth/signin${queryString}`}
        className={isCartHeader ? "ms-2.5" : undefined}
        isCartHeader={isCartHeader}
      />
      <Sep isCartHeader={isCartHeader} />
      <NavItem
        title={t("shop.signup")}
        href={`/auth/signup${queryString}`}
        isCartHeader={isCartHeader}
      />
    </>
  );
}
