"use client";

import { useState, useTransition } from "react";
import { useLocale } from "next-intl";
import { languageOptions, parseLocale } from "@/i18n/locales";
import { useShopT } from "@/i18n/shop/client";
import { useAdminT } from "@/i18n/admin/client";
import { setUserLocale } from "@/services/locale";
import { CheckIcon, LanguageIcon } from "@heroicons/react/24/outline";
import HeaderSettingsPopover from "./header-settings-popover";

/** A single header pattern shared by storefront and admin. Native language
 * names and canonical locale-cookie/server action remain unchanged. */
export default function ShopLanguageDialog({ admin = false }: { admin?: boolean }) {
  const locale = parseLocale(useLocale());
  const shopT = useShopT();
  const adminT = useAdminT();
  const label = admin ? adminT("header.language") : shopT("shop.language");
  const [pending, start] = useTransition();
  const [error, setError] = useState(false);
  const options = languageOptions.filter((option) => option.key !== "ug" || locale === "ug");
  return (
    <HeaderSettingsPopover
      admin={admin}
      kind="language"
      label={label}
      icon={<LanguageIcon aria-hidden="true" className="size-5" />}
      initialFocus='[data-locale-option][aria-pressed="true"]'
      onVisibilityChange={(open) => {
        if (open) setError(false);
      }}
      content={(closeAndFocus) => (
        <div className="header-language-options">
          <ul className="flex flex-col gap-1" aria-label={label}>
            {options.map((option) => (
              <li key={option.key}>
                <button
                  type="button"
                  data-locale-option
                  aria-pressed={locale === option.key}
                  disabled={pending}
                  className="header-language-option"
                  onClick={() => {
                    if (option.key === locale) {
                      closeAndFocus();
                      return;
                    }
                    start(async () => {
                      try {
                        await setUserLocale(option.key);
                        closeAndFocus();
                      } catch {
                        setError(true);
                      }
                    });
                  }}
                >
                  <span lang={option.key} dir="auto">
                    {option.label}
                  </span>
                  {locale === option.key && (
                    <CheckIcon aria-hidden="true" className="size-4 shrink-0" />
                  )}
                </button>
              </li>
            ))}
          </ul>
          {error && (
            <p role="alert" className="mt-2 text-[var(--color-error)]">
              {shopT("shop.languageError")}
            </p>
          )}
        </div>
      )}
    />
  );
}
