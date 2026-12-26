"use client";
import { BoltIcon } from "@heroicons/react/24/solid";
import styles from "./styles.module.css";
import { useLocale } from "next-intl";
import { useFlashOffers } from "@/app/(shop)/(home)/use-flash-offers";
import FlashCountdown from "@/app/(shop)/(home)/flash-countdown";
import { flashT } from "@/i18n/flash-sale/messages";
import type { ProductSku } from "@/types/product";
import { flashAvailability, selectProductFlashOffer } from "@/modules/flash-sale/inline-purchase";
import { useCallback, useState } from "react";

export function useProductFlashOffer(
  productId: number,
  sku: ProductSku | undefined,
  enabled: boolean,
) {
  const { offers, ready, receivedAt, refresh } = useFlashOffers(sku?.id, enabled && !!sku);
  const [observedClock, setObservedClock] = useState(() => Date.now());
  const offer = enabled && sku ? selectProductFlashOffer(offers, productId, sku.id) : undefined;
  const clock = Math.max(receivedAt, observedClock);
  const status = flashAvailability(offer, receivedAt, sku?.attributeRevision ?? 1, clock);
  const expire = useCallback(() => {
    setObservedClock(Date.now());
    refresh();
  }, [refresh]);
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
  const { offer, status, receivedAt, clock, refresh } = state;
  if (!offer) return null;
  const now = offer.serverNow + Math.max(0, clock - receivedAt);
  const timed = status === "upcoming" || status === "active";
  return (
    <aside data-product-flash-offer="" className={styles.promoCard}>
      <div className={styles.promoIdentity}>
        <div className={styles.promoTitleRow}>
          <span className={styles.promoBadge}>
            <BoltIcon aria-hidden="true" className="size-4" />
            {t("buyerBadge")}
          </span>
          <strong className={styles.promoTitle}>{offer.title}</strong>
        </div>
        {offer.perUserLimit != null && (
          <p className={styles.promoLimit}>
            {t("buyerLimit")}: {offer.perUserLimit}
          </p>
        )}
      </div>
      {timed ? (
        <div className={styles.promoCountdown}>
          <span className={styles.promoTimeLabel}>
            {t(status === "upcoming" ? "startsIn" : "countdown")}
          </span>
          <FlashCountdown
            appearance="product"
            dayLabel={t("dayUnit")}
            durationSeconds={Math.max(
              0,
              Math.ceil(((status === "upcoming" ? offer.startsAt : offer.endsAt) - now) / 1000),
            )}
            onExpire={refresh}
          />
        </div>
      ) : (
        <span className={styles.promoState} role="status">
          {t(status === "ended" ? "ended" : status === "soldOut" ? "soldOut" : "unavailable")}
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
