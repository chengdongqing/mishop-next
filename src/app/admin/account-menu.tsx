"use client";
import { useState, useTransition } from "react";
import { ChevronDownIcon, UserCircleIcon } from "@heroicons/react/24/outline";
import { useAdminT } from "@/i18n/admin/client";
import { signOut } from "@/services/auth";
import HeaderSettingsPopover from "@/components/layout/header-settings-popover";

export default function AccountMenu({ name, position }: { name: string; position: string }) {
  const t = useAdminT();
  const [open, setOpen] = useState(false);
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  return (
    <HeaderSettingsPopover
      admin
      kind="account"
      label={name + " · " + position}
      open={open}
      onVisibilityChange={setOpen}
      triggerClassName="group flex h-11 min-w-28 cursor-pointer items-center justify-end gap-1.5 rounded-lg px-2.5 py-1 text-end text-sm hover:bg-neutral-100 aria-expanded:bg-neutral-100"
      initialFocus="[data-admin-account-link]"
      icon={
        <>
          <UserCircleIcon data-admin-account-icon className="size-6 shrink-0" aria-hidden />
          <span data-admin-account-text className="min-w-0 max-w-36">
            <span className="block truncate text-sm font-medium leading-5 text-neutral-800">
              {name}
            </span>
            <span className="block truncate text-xs leading-4 text-neutral-500" title={position}>
              {position}
            </span>
          </span>
          <ChevronDownIcon
            className="ms-1 size-3.5 shrink-0 text-neutral-500 transition-transform group-aria-expanded:rotate-180"
            aria-hidden
          />
        </>
      }
      content={(closeAndFocus) => (
        <div className="min-w-0 break-words text-center text-sm">
          {[
            { href: "/account/profile", label: t("header.account") },
            { href: "/account?action=password", label: t("header.password") },
          ].map(({ href, label }) => (
            <a
              data-admin-account-link
              className="header-account-option"
              key={href}
              target="_blank"
              rel="noopener noreferrer"
              href={href}
              onClick={closeAndFocus}
            >
              {label}
            </a>
          ))}
          <div className="mt-1 border-t border-neutral-100 pt-1">
            <button
              type="button"
              className="header-account-option header-account-option-danger"
              disabled={pending}
              onClick={() =>
                start(async () => {
                  setError(false);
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
              {pending ? t("header.loggingOut") : t("header.logout")}
            </button>
          </div>
          {error && (
            <p role="alert" className="mt-1 text-[var(--color-error)]">
              {t("header.logoutError")}
            </p>
          )}
        </div>
      )}
    />
  );
}
