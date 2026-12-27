"use client";

import type { Theme } from "@/types/common";
import { setUserTheme } from "@/services/theme";
import {
  isThemePreference,
  THEME_COOKIE_NAME,
  THEME_COOKIE_MAX_AGE,
} from "@/modules/admin/appearance/preference";
import {
  createContext,
  type PropsWithChildren,
  use,
  useEffect,
  useState,
  useTransition,
} from "react";

type SharedTheme = { theme: Theme; setTheme: (value: Theme) => void; pending: boolean };
const ThemeContext = createContext<SharedTheme | null>(null);
function useThemeContext() {
  const context = use(ThemeContext);
  if (!context) throw new Error("useTheme must be used within ThemeContext");
  return context;
}
export function useTheme() {
  return useThemeContext().theme;
}
export function useThemePreference() {
  return useThemeContext();
}
function persistThemePreference(theme: Theme) {
  // Synchronize this harmless canonical preference immediately so reloading
  // during the optimistic update cannot restore the previous cookie value.
  document.cookie = `${THEME_COOKIE_NAME}=${theme}; Path=/; Max-Age=${THEME_COOKIE_MAX_AGE}; SameSite=Lax`;
}
function applyTheme(theme: Theme) {
  const root = document.documentElement;
  root.dataset.theme = theme;
  root.classList.toggle(
    "dark",
    theme === "dark" ||
      (theme === "system" && window.matchMedia("(prefers-color-scheme: dark)").matches),
  );
}
function readBrowserTheme(): Theme {
  const value = document.cookie
    .split(";")
    .map((part) => part.trim())
    .find((part) => part.startsWith(THEME_COOKIE_NAME + "="))
    ?.split("=")[1];
  return isThemePreference(value) ? value : "system";
}
export function ThemeProvider({
  children,
  theme: serverTheme,
}: PropsWithChildren<{ theme?: Theme }>) {
  const [theme, setValue] = useState(serverTheme ?? "system");
  const [pending, start] = useTransition();
  useEffect(() => setValue(serverTheme ?? readBrowserTheme()), [serverTheme]);
  useEffect(() => {
    const applied = serverTheme === undefined ? readBrowserTheme() : theme;
    applyTheme(applied);
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const sync = () => applyTheme(applied);
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, [theme, serverTheme]);
  function setTheme(value: Theme) {
    if (!isThemePreference(value) || pending) return;
    const previous = theme;
    persistThemePreference(value);
    setValue(value);
    applyTheme(value);
    start(async () => {
      try {
        await setUserTheme(value);
      } catch {
        persistThemePreference(previous);
        setValue(previous);
        applyTheme(previous);
      }
    });
  }
  return <ThemeContext value={{ theme, setTheme, pending }}>{children}</ThemeContext>;
}
