"use client";
import { useShopT } from "@/i18n/shop/client";

import { useUserInfo } from "@/contexts/user-info-context";
import clsx from "clsx";
import UserAvatar from "@/components/ui/user-avatar";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { HTMLAttributeAnchorTarget, PropsWithChildren } from "react";

export default function SideBar() {
  return (
    <aside className={"w-full shrink-0 lg:w-[260px] rounded-sm shadow-[0_20px_50px_6px_#a3a3a31a]"}>
      <UserInfo />
      <NavBar />
    </aside>
  );
}

function NavBar() {
  const t = useShopT();
  return (
    <nav className={"mt-5"}>
      <ul>
        <NavItem href={"/account"}>{t("shopHome.accountLoginSecurity")}</NavItem>
        <NavItem href={"/account/profile"}>{t("shopHome.personalInfo")}</NavItem>
        <NavItem href={"/account/privacy"}>{t("shopHome.accountPrivacy")}</NavItem>
        <NavItem href={"/legal/help"} target={"_blank"}>
          {t("shopHome.helpCenter")}
        </NavItem>
      </ul>
    </nav>
  );
}

function NavItem({
  children,
  href,
  target,
}: PropsWithChildren<{ href: string; target?: HTMLAttributeAnchorTarget }>) {
  const pathname = usePathname();
  const isActive = href === pathname || (href === "/account" && pathname === "/account/devices");

  return (
    <li>
      <Link
        href={href}
        target={target}
        className={clsx(
          "block h-[60] cursor-pointer text-base leading-[60px] not-rtl:border-l-6 not-rtl:pl-[64] rtl:border-r-6 rtl:pr-[64]",
          isActive
            ? "border-[var(--color-primary)] bg-[#fff3e6] dark:bg-[#321300]"
            : "border-transparent",
        )}
      >
        {children}
      </Link>
    </li>
  );
}

function UserInfo() {
  const t = useShopT();
  const userInfo = useUserInfo()!;

  return (
    <div
      className={clsx(
        'bg-[url("https://cdn.web-global.fds.api.mi-img.com/mcfe--mi-account/static/static/media/background.fdf39507..png")] bg-cover p-[40_20] text-center',
        "dark:filter-[invert(1)_hue-rotate(180deg)]",
      )}
    >
      <div className={"dark:filter-[invert(1)_hue-rotate(180deg)]"}>
        <UserAvatar
          src={userInfo.avatarUrl}
          alt={t("shopHome.userAvatar")}
          size={80}
          className="mb-1 inline size-20"
        />
        <h4 className={"break-words text-lg leading-[40px]"} dir={"ltr"}>
          {userInfo.name}
          <br />
          {userInfo.emailVerified ? userInfo.email : userInfo.phone ? `+86 ${userInfo.phone}` : ""}
        </h4>
      </div>
    </div>
  );
}
