"use server";

import { Theme } from "@/types/common";
import { cookies } from "next/headers";

import {
  isThemePreference,
  THEME_COOKIE_NAME,
  THEME_COOKIE_MAX_AGE,
} from "@/modules/admin/appearance/preference";

const defaultTheme: Theme = "system";

export async function getUserTheme() {
  const value = (await cookies()).get(THEME_COOKIE_NAME)?.value;
  return isThemePreference(value) ? value : defaultTheme;
}

export async function setUserTheme(theme: Theme) {
  if (!isThemePreference(theme)) throw new Error("Invalid theme");
  (await cookies()).set(THEME_COOKIE_NAME, theme, {
    path: "/",
    sameSite: "lax",
    maxAge: THEME_COOKIE_MAX_AGE,
  });
}
