import { supportedLocales, parseLocale } from "@/i18n/locales";
import { getUserLocale } from "@/services/locale";
import deepmerge from "deepmerge";
import { getRequestConfig } from "next-intl/server";

export default getRequestConfig(async ({ requestLocale }) => {
  const explicit = await requestLocale;
  const locale =
    explicit && supportedLocales.includes(explicit as (typeof supportedLocales)[number])
      ? parseLocale(explicit)
      : await getUserLocale();

  const userMessages = (await import(`./messages/${locale}.json`)).default;
  const defaultMessages = (await import("./messages/zh-CN.json")).default;

  return {
    locale,
    messages: deepmerge(defaultMessages, userMessages),
  };
});
