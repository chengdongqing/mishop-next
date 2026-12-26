"use client";
import { createContext, use, useEffect, useState, type PropsWithChildren } from "react";
import { useRouter } from "next/navigation";
import { parseLocalePreference, detectBrowserLocale, type LocalePreference } from "@/i18n/locales";
import { localePath } from "@/modules/storefront/locale-path";
const LocalePreferenceContext = createContext<LocalePreference>("system");
export function useLocalePreference() {
  return use(LocalePreferenceContext);
}
function browserPreference() {
  return parseLocalePreference(
    document.cookie
      .split(";")
      .map((v) => v.trim())
      .find((v) => v.startsWith("locale="))
      ?.split("=")[1],
  );
}
export function LocalePreferenceProvider({
  preference,
  children,
}: PropsWithChildren<{ preference?: LocalePreference }>) {
  const router = useRouter();
  const [value, setValue] = useState(preference ?? "system");
  useEffect(() => setValue(preference ?? browserPreference()), [preference]);
  useEffect(() => {
    if (value !== "system") return;
    const refresh = () => {
      const current = localePath(location.pathname);
      if (current) {
        const target = detectBrowserLocale(navigator.languages.join(","));
        if (current !== target)
          location.assign(
            "/" +
              target +
              location.pathname.slice(current.length + 1) +
              location.search +
              location.hash,
          );
      } else router.refresh();
    };
    window.addEventListener("languagechange", refresh);
    return () => window.removeEventListener("languagechange", refresh);
  }, [value, router]);
  return <LocalePreferenceContext value={value}>{children}</LocalePreferenceContext>;
}
