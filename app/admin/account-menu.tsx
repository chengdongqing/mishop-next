"use client";
import { useRef, useState, useTransition } from "react";
import UserAvatar from "@/components/ui/user-avatar";

import {
  ChevronDownIcon,
  UserCircleIcon,
  KeyIcon,
  ArrowRightStartOnRectangleIcon,
} from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";
import { signOut } from "@/services/auth";
export default function AccountMenu({
  name,
  avatar,
  position,
}: {
  name: string;
  avatar: string | null;
  position: string;
}) {
  const t = useAdminT();
  const trigger = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <div
      className="relative"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
      onKeyDown={(e) => {
        if (e.key === "Escape") {
          setOpen(false);
          trigger.current?.focus();
        }
      }}
    >
      <button
        ref={trigger}
        type="button"
        aria-expanded={open}
        aria-controls="admin-account"
        onClick={() => setOpen(!open)}
        className="flex h-11 cursor-pointer items-center gap-2.5 rounded-lg px-2.5 py-1 text-start text-sm hover:bg-neutral-100 aria-expanded:bg-neutral-100"
      >
        <UserAvatar src={avatar} size={32} alt="" className="size-8 rounded-full" />
        <span className="min-w-0 max-w-44">
          <span className="block truncate text-sm font-medium leading-5 text-neutral-800">
            {name}
          </span>
          <span className="block truncate text-xs leading-4 text-neutral-500" title={position}>
            {position}
          </span>
        </span>
        <ChevronDownIcon
          className={
            "ms-1 size-3.5 text-neutral-500 transition-transform " + (open ? "rotate-180" : "")
          }
          aria-hidden
        />
      </button>
      <div
        hidden={!open}
        id="admin-account"
        className="absolute end-0 top-full z-50 mt-2 w-52 rounded-xl border border-neutral-200 bg-white p-1.5 text-sm text-neutral-700 shadow-[0_8px_24px_rgba(0,0,0,0.09)]"
      >
        {[
          { href: "/account/profile", label: t("header.account"), Icon: UserCircleIcon },
          { href: "/account?action=password", label: t("header.password"), Icon: KeyIcon },
        ].map(({ href, label, Icon }) => (
          <a
            className="flex items-center gap-2.5 rounded-lg px-3 py-2 hover:bg-neutral-100"
            key={href}
            target="_blank"
            rel="noopener noreferrer"
            href={href}
            onClick={() => {
              setOpen(false);
              trigger.current?.focus();
            }}
          >
            <Icon aria-hidden className="size-4 text-neutral-500" />
            {label}
          </a>
        ))}
        <div className="mt-1 border-t border-neutral-100 pt-1">
          <button
            type="button"
            className="flex w-full cursor-pointer items-center gap-2.5 rounded-lg px-3 py-2 text-red-700 hover:bg-red-50"
            disabled={pending}
            onClick={() =>
              start(async () => {
                try {
                  await signOut();
                  window.location.replace("/auth/signin?callback=%2Fadmin");
                } catch {
                  setError(true);
                  setOpen(true);
                }
              })
            }
          >
            <ArrowRightStartOnRectangleIcon aria-hidden className="size-4" />
            {pending ? t("header.loggingOut") : t("header.logout")}
          </button>
          <p className="px-3 pb-2 text-xs leading-5 text-neutral-500">{t("header.logoutNote")}</p>
        </div>
        {error && <p role="alert">{t("header.logoutError")}</p>}
      </div>
    </div>
  );
}
