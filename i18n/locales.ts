import type { Locale } from "@/types/common";
export const supportedLocales = [
  "zh-CN",
  "zh-TW",
  "en",
  "ar",
  "ug",
] as const satisfies readonly Locale[];
export const languageOptions = [
  { key: "zh-CN", label: "简体中文" },
  { key: "zh-TW", label: "繁體中文" },
  { key: "en", label: "English" },
  { key: "ar", label: "العربية" },
  { key: "ug", label: "ئۇيغۇرچە" },
] as const;
export function parseLocale(value: unknown): Locale {
  return typeof value === "string" && supportedLocales.includes(value as Locale)
    ? (value as Locale)
    : "zh-CN";
}
export function localeDirection(locale: Locale) {
  return locale === "ar" || locale === "ug" ? ("rtl" as const) : ("ltr" as const);
}
