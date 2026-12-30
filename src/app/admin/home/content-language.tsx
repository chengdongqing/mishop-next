"use client";
import { useContext, useState, type ReactNode } from "react";
import AdminAntdProvider from "@/components/admin/antd-provider";
import {
  EditingLanguagePicker,
  LocalizedEditingLanguageContext,
} from "@/components/admin/localized-text-input";
import { useAdminT } from "@/i18n/admin/client";
import {
  DEFAULT_CONTENT_LOCALE,
  localizedContent,
  normalizeLocalizedContentTranslations,
} from "@/i18n/localized-content";
import type { Locale } from "@/types/common";

export function HomeContentLanguageScope({ children }: { children: ReactNode }) {
  const [locale, setLocale] = useState<Locale>(DEFAULT_CONTENT_LOCALE);
  return (
    <LocalizedEditingLanguageContext.Provider value={{ locale, setLocale }}>
      {children}
    </LocalizedEditingLanguageContext.Provider>
  );
}

export function HomeContentLanguagePicker() {
  const scope = useContext(LocalizedEditingLanguageContext);
  const t = useAdminT();
  if (!scope) return null;
  return (
    <AdminAntdProvider>
      <EditingLanguagePicker
        locale={scope.locale}
        setLocale={scope.setLocale}
        label={t("localizedContent.language")}
      />
    </AdminAntdProvider>
  );
}

/** Editing language is distinct from administrator UI language. */
export function useHomeContentText() {
  const locale = useContext(LocalizedEditingLanguageContext)?.locale ?? DEFAULT_CONTENT_LOCALE;
  return (base: string, translations: unknown, field: string) =>
    localizedContent(base, normalizeLocalizedContentTranslations(translations), field, locale);
}
