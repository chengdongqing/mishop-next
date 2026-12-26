"use client";
import { BoltIcon } from "@heroicons/react/24/solid";
import { useLocale } from "next-intl";
import { useFlashOffers } from "@/app/(shop)/(home)/use-flash-offers";
import FlashCountdown from "@/app/(shop)/(home)/flash-countdown";
import { flashT } from "@/i18n/flash-sale/messages";
import type { ProductSku } from "@/types/product";
import { flashAvailability, selectProductFlashOffer } from "@/modules/flash-sale/inline-purchase";
import { useCallback, useEffect, useState } from "react";

export function useProductFlashOffer(
  productId: number,
  sku: ProductSku | undefined,
  enabled: boolean,
) {
  const { offers, ready, receivedAt, refresh } = useFlashOffers(sku?.id, enabled && !!sku);
  const [observedClock, setObservedClock] = useState(() => Date.now());
  const [expired, setExpired] = useState<string[]>([]);
  const clock = Math.max(receivedAt, observedClock);
  const offer =
    enabled && sku
      ? selectProductFlashOffer(
          offers.filter((row) => !expired.includes(`${row.id}:${row.endsAt}`)),
          productId,
          sku.id,
          receivedAt,
          clock,
        )
      : undefined;
  const status = flashAvailability(offer, receivedAt, sku?.attributeRevision ?? 1, clock);
  const expire = useCallback(() => {
    setObservedClock(Date.now());
    refresh();
  }, [refresh]);
  // The offer state must change at the actual boundary even when the card is
  // sold out (no countdown) or a cached response still contains an expired row.
  useEffect(() => {
    if (!offer || !receivedAt) return;
    const boundary = status === "upcoming" ? offer.startsAt : offer.endsAt;
    const delay = boundary - offer.serverNow - Math.max(0, Date.now() - receivedAt);
    const timer = setTimeout(
      () => {
        if (offer.serverNow + Math.max(0, Date.now() - receivedAt) >= offer.endsAt) {
          // Never resurrect a completed session if a delayed cached response
          // arrives. Extending an event produces a different end-time key.
          const key = `${offer.id}:${offer.endsAt}`;
          setExpired((keys) => (keys.includes(key) ? keys : [...keys.slice(-63), key]));
        }
        expire();
      },
      Math.max(0, Math.min(delay, 2_147_483_647)),
    );
    return () => clearTimeout(timer);
  }, [offer, status, receivedAt, expire]);
  return {
    offer,
    status,
    receivedAt,
    clock,
    refresh: expire,
    ready,
  };
}
export type ProductFlashState = ReturnType<typeof useProductFlashOffer>;
export default function ProductFlashOffer({ state }: { state: ProductFlashState }) {
  const t = flashT(useLocale());
  const { offer, status, receivedAt, clock } = state;
  if (!offer || status === "ended" || status === "unavailable") return null;
  const now = offer.serverNow + Math.max(0, clock - receivedAt);
  const timed = status === "upcoming" || status === "active";
  return (
    <aside
      data-product-flash-offer=""
      className="my-4 flex flex-wrap items-center justify-between gap-3.5 rounded-xl border [border-color:color-mix(in_srgb,var(--action-text)_22%,var(--color-border))] [background:linear-gradient(105deg,color-mix(in_srgb,var(--action-text)_7%,var(--color-bg)),var(--color-bg))] px-4 py-3.5"
    >
      <div className="min-w-0 flex-[1_1_180px]">
        <div className="flex flex-wrap items-center gap-x-[9px] gap-y-1.5">
          <span className="inline-flex items-center gap-[3px] whitespace-nowrap rounded-[5px] bg-[var(--action-bg)] px-[7px] py-1 text-[11px] font-[650] text-[var(--action-on-bg)]">
            <BoltIcon aria-hidden="true" className="size-4" />
            {t("buyerBadge")}
          </span>
          <strong className="text-[15px] leading-[1.5] text-[var(--color-text-primary)] [overflow-wrap:anywhere]">
            {offer.title}
          </strong>
        </div>
        {offer.perUserLimit != null && (
          <p className="mt-1.5 text-[12px] text-[var(--color-text-secondary)]">
            {t("buyerLimit")}: {offer.perUserLimit}
          </p>
        )}
      </div>
      {timed ? (
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-[7px]">
          <span className="text-[12px] font-[550] text-[var(--action-text)]">
            {t(status === "upcoming" ? "startsIn" : "countdown")}
          </span>
          <FlashCountdown
            appearance="product"
            dayLabel={t("dayUnit")}
            durationSeconds={Math.max(
              0,
              Math.ceil(((status === "upcoming" ? offer.startsAt : offer.endsAt) - now) / 1000),
            )}
          />
        </div>
      ) : (
        <span
          className="rounded-[6px] bg-[var(--color-bg-secondary)] px-[9px] py-1.5 text-[12px] font-[550] text-[var(--color-text-secondary)]"
          role="status"
        >
          {t(status === "soldOut" ? "soldOut" : "unavailable")}
        </span>
      )}
      {status === "upcoming" && (
        <span role="status" className="sr-only">
          {t("upcoming")}
        </span>
      )}
    </aside>
  );
}
