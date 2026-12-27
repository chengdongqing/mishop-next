import { supportedLocales, parseLocale } from "@/i18n/locales";
import { getUserLocale } from "@/services/locale";
import { getRequestConfig } from "next-intl/server";

export default getRequestConfig(async ({ requestLocale }) => {
  const explicit = await requestLocale;
  const locale =
    explicit && supportedLocales.includes(explicit as (typeof supportedLocales)[number])
      ? parseLocale(explicit)
      : await getUserLocale();

  const messages = (await import(`./messages/${locale}.json`)).default;
  return { locale, messages };
});
