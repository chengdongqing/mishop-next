import type { Theme } from "@/types/common";

/** Shared, non-sensitive browser preference; no authentication or account data. */
export const THEME_COOKIE_NAME = "theme";
export const THEME_COOKIE_MAX_AGE = 30 * 24 * 60 * 60;
export function isThemePreference(value: unknown): value is Theme {
  return value === "light" || value === "dark" || value === "system";
}
