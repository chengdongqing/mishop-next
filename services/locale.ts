"use server";

import { cookies, headers } from "next/headers";
import {
  parseLocalePreference,
  resolveLocale,
  supportedLocales,
  type LocalePreference,
} from "@/i18n/locales";
const COOKIE_NAME = "locale";
export async function getUserLocalePreference(): Promise<LocalePreference> {
  return parseLocalePreference((await cookies()).get(COOKIE_NAME)?.value);
}
export async function getUserLocale() {
  const [preference, requestHeaders] = await Promise.all([getUserLocalePreference(), headers()]);
  const explicit = requestHeaders.get("x-mishop-shop-locale");
  if (explicit && supportedLocales.includes(explicit as (typeof supportedLocales)[number]))
    return resolveLocale(parseLocalePreference(explicit), null);
  return resolveLocale(preference, requestHeaders.get("accept-language"));
}
export async function setUserLocale(locale: LocalePreference) {
  if (locale !== "system" && !supportedLocales.includes(locale)) throw new Error("Invalid locale");
  (await cookies()).set(COOKIE_NAME, locale, { path: "/", sameSite: "lax", maxAge: 2592000 });
}
