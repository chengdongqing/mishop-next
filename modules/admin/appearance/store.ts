"use client";
import { useSyncExternalStore } from "react";
import { useTheme } from "@/contexts/theme-context";
import {
  ADMIN_APPEARANCE_QUERY,
  adminAppearanceScope,
  resolveAdminAppearance,
  type ResolvedAdminAppearance,
} from "./model";
function subscribe(callback: () => void) {
  const media = window.matchMedia(ADMIN_APPEARANCE_QUERY);
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
const isSystemDark = () => window.matchMedia(ADMIN_APPEARANCE_QUERY).matches;
export function applyAdminAppearance(
  scope = adminAppearanceScope(
    window.location.pathname,
    new URLSearchParams(window.location.search).get("callback"),
  ),
  resolved: ResolvedAdminAppearance = resolveAdminAppearance(
    (document.documentElement.dataset.theme || "system") as "system" | "light" | "dark",
    isSystemDark(),
  ),
) {
  const root = document.documentElement;
  if (scope) {
    root.dataset.mishopAdminScope = scope;
    root.dataset.mishopAdminTheme = resolved;
  } else {
    delete root.dataset.mishopAdminScope;
    delete root.dataset.mishopAdminTheme;
  }
}
export function useAdminAppearance() {
  return useTheme();
}
export function useResolvedAdminAppearance() {
  const theme = useTheme(),
    systemDark = useSyncExternalStore(subscribe, isSystemDark, () => false);
  return resolveAdminAppearance(theme, systemDark);
}
