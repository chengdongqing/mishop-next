"use client";
import { useLocale } from "next-intl";
import { useMemo } from "react";
import { formatQuantity, type QuantityUnit } from "@/i18n/admin/quantity";
import { shopPrice, createShopT } from "./messages";
export function useShopT() {
  const locale = useLocale();
  return useMemo(() => createShopT(locale), [locale]);
}

export function useShopFormats() {
  const locale = useLocale();
  return {
    price: (value: string | number | undefined | null, symbol = false) =>
      shopPrice(locale, value ?? 0, symbol),
    count: (value: number, unit: QuantityUnit = "item") => formatQuantity(locale, value, unit),
  };
}
