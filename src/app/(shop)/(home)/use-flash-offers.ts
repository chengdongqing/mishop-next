"use client";
import { useEffect, useState, useCallback } from "react";
import { listFlashOffers } from "@/app/(shop)/promotion-actions";
import { subscribeVisibleRefresh } from "@/contexts/visible-refresh";
import type { FlashOffer } from "@/modules/flash-sale/read";
export function useFlashOffers(skuId?: number, enabled = true) {
  const [snapshot, setSnapshot] = useState<{
    skuId?: number;
    offers: FlashOffer[];
    receivedAt: number;
  }>({ offers: [], receivedAt: 0 });
  const [epoch, bump] = useState(0);
  const refresh = useCallback(() => bump((v) => v + 1), []);
  useEffect(() => {
    if (!enabled) return;
    let done = false;
    const load = async () => {
      try {
        const offers = await listFlashOffers(skuId);
        if (!done) setSnapshot({ skuId, offers, receivedAt: Date.now() });
      } catch {
        if (!done) setSnapshot({ skuId, offers: [], receivedAt: Date.now() });
      }
    };
    const stop = subscribeVisibleRefresh(load, 15000);
    return () => {
      done = true;
      stop();
    };
  }, [skuId, epoch, enabled]);
  return {
    offers: enabled && snapshot.skuId === skuId ? snapshot.offers : [],
    ready: enabled && snapshot.skuId === skuId && snapshot.receivedAt > 0,
    receivedAt: snapshot.receivedAt,
    refresh,
  };
}
