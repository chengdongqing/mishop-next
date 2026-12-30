"use client";
import { useLocale } from "next-intl";
import { useCallback, useEffect, useRef, useState } from "react";
import { listFlashOffers } from "@/app/(shop)/promotion-actions";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";
import type { FlashOffer } from "@/modules/flash-sale/read";

export function useFlashOffers(skuId?: number, enabled = true) {
  const locale = useLocale();
  const [snapshot, setSnapshot] = useState<{
    skuId?: number;
    locale?: string;
    offers: FlashOffer[];
    receivedAt: number;
  }>({ offers: [], receivedAt: 0 });
  const [epoch, bump] = useState(0);
  const refresh = useCallback(() => bump((v) => v + 1), []);
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [skuId, epoch, enabled, locale],
  );
  const load = useCallback(async () => {
    const current = generation.current;
    try {
      const offers = await listFlashOffers(skuId, locale);
      if (current === generation.current)
        setSnapshot({ skuId, locale, offers, receivedAt: Date.now() });
    } catch {
      if (current === generation.current)
        setSnapshot({ skuId, locale, offers: [], receivedAt: Date.now() });
    }
  }, [skuId, locale]);
  useRealtimeInvalidation("storefront", load, {
    enabled,
    refreshKey: (skuId ?? "all") + ":" + locale + ":" + epoch,
    debounceMs: 1100,
    fallbackMs: 15000,
    connectedMs: skuId === undefined ? 60000 : 30000,
  });
  return {
    offers:
      enabled && snapshot.skuId === skuId && snapshot.locale === locale ? snapshot.offers : [],
    ready:
      enabled && snapshot.skuId === skuId && snapshot.locale === locale && snapshot.receivedAt > 0,
    receivedAt: snapshot.receivedAt,
    refresh,
  };
}
