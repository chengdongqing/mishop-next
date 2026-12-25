"use server";

import { Locale } from "@/types/common";
import { cookies } from "next/headers";
import { parseLocale, supportedLocales } from "@/i18n/locales";

const COOKIE_NAME = "locale";

export async function getUserLocale() {
  return parseLocale((await cookies()).get(COOKIE_NAME)?.value);
}

export async function setUserLocale(locale: Locale) {
  if (!supportedLocales.includes(locale)) throw new Error("Invalid locale");
  (await cookies()).set(COOKIE_NAME, locale, {
    path: "/",
    sameSite: "lax",
    maxAge: 2592000, // 单位秒，一个月
  });
}
