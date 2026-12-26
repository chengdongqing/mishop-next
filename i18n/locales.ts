import type { Locale } from "@/types/common";
export const supportedLocales = ["zh-CN", "zh-TW", "en", "ar"] as const satisfies readonly Locale[];
export const languageOptions = [
  { key: "zh-CN", label: "简体中文" },
  { key: "zh-TW", label: "繁體中文" },
  { key: "en", label: "English" },
  { key: "ar", label: "العربية" },
] as const;
export function parseLocale(value: unknown): Locale {
  return typeof value === "string" && supportedLocales.includes(value as Locale)
    ? (value as Locale)
    : "zh-CN";
}
export function localeDirection(locale: Locale) {
  return locale === "ar" ? ("rtl" as const) : ("ltr" as const);
}

export type LocalePreference = Locale | "system";
export function parseLocalePreference(value: unknown): LocalePreference {
  // A retired language cookie used to be a manual preference. Keep it safe
  // and deterministic for existing sessions instead of selecting an unwanted locale.
  if (value === "ug" || value === "ug-CN") return "zh-CN";
  return typeof value === "string" && supportedLocales.includes(value as Locale)
    ? (value as Locale)
    : "system";
}
/** Use browser-provided language preferences, never location or IP. */
export function detectBrowserLocale(acceptLanguage: string | null | undefined): Locale {
  const candidates = (acceptLanguage ?? "")
    .slice(0, 4096)
    .split(",")
    .map((part, order) => {
      const [tag, ...parameters] = part.trim().split(";");
      const weight = parameters
        .map((parameter) => parameter.trim())
        .find((parameter) => /^q=/i.test(parameter));
      const quality = weight === undefined ? 1 : Number(weight.slice(2));
      return { tag: tag.trim().toLowerCase(), quality, order };
    })
    .filter(({ tag, quality }) => tag && quality > 0 && quality <= 1)
    .sort((a, b) => b.quality - a.quality || a.order - b.order);
  for (const { tag } of candidates) {
    try {
      const locale = new Intl.Locale(tag);
      if (locale.language === "zh") {
        if (
          locale.script === "Hant" ||
          (!locale.script && ["TW", "HK", "MO"].includes(locale.region ?? ""))
        )
          return "zh-TW";
        return "zh-CN";
      }
      if (locale.language === "en" || locale.language === "ar") return locale.language;
    } catch {
      // A wildcard or malformed tag is not a concrete supported language.
    }
  }
  return "zh-CN";
}
export function resolveLocale(
  preference: LocalePreference,
  acceptLanguage: string | null | undefined,
): Locale {
  return preference === "system" ? detectBrowserLocale(acceptLanguage) : preference;
}
