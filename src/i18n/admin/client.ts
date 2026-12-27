"use client";
import { useLocale } from "next-intl";
import { useMemo } from "react";
import { createAdminT } from "./messages";
export function useAdminT() {
  const locale = useLocale();
  return useMemo(() => createAdminT(locale), [locale]);
}
