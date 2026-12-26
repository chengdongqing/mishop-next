"use client";

import { useShopFormats, useShopT } from "@/i18n/shop/client";
import { useFlashOffers } from "./use-flash-offers";
import { flashBuyHref } from "@/modules/flash-sale/inline-purchase";
import { flashT } from "@/i18n/flash-sale/messages";
import { useLocale } from "next-intl";
import { PublicLink } from "@/contexts/public-route-locale";

import ProductImage from "@/components/ui/product-image";
import { BoltIcon, ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import FlashLoop, { type FlashLoopHandle } from "./flash-loop";
import { useEffect, useRef, useState } from "react";
import styles from "./flash-sale-preview.module.css";
import FlashCountdown from "./flash-countdown";
import { nextFlashBoundary, selectedFlashSession, visibleFlashSessions } from "./flash-sessions";

const colors = ["#e53935", "#ffac13", "#83c44e", "#2196f3", "#a668dc", "#00aeb2"];

export default function FlashSalePreview() {
  const t = useShopT();
  const f = flashT(useLocale());
  const { price } = useShopFormats();
  const { offers, receivedAt, refresh } = useFlashOffers();
  const [preferred, setPreferred] = useState<number | null>(null);
  const carousel = useRef<FlashLoopHandle>(null);
  const now = offers.length ? offers[0].serverNow + Math.max(0, Date.now() - receivedAt) : 0;
  const sessions = visibleFlashSessions(offers, now);
  const cards = selectedFlashSession(sessions, preferred);
  const first = cards[0];
  const boundary = nextFlashBoundary(offers, now);
  // One boundary timer per section (not per scene or card); the countdown
  // only updates its own numbers. Re-read at any event start/end, not solely
  // the selected event, so a finished tab vanishes automatically.
  useEffect(() => {
    if (boundary === undefined || !offers.length) return;
    const remaining = boundary - offers[0].serverNow - Math.max(0, Date.now() - receivedAt);
    const timer = setTimeout(refresh, Math.max(1, Math.min(remaining, 2147483647)));
    return () => clearTimeout(timer);
  }, [boundary, offers, receivedAt, refresh]);
  if (!first) return null;
  const upcoming = now < first.startsAt;
  const deadline = upcoming ? first.startsAt : first.endsAt;
  const duration = Math.max(0, Math.ceil((deadline - now) / 1000));
  const canScroll = cards.length > 4;
  return (
    <section className={styles.section} aria-labelledby="flash-sale-title" data-flash-sale>
      <header className={styles.header}>
        <div className={styles.titleGroup}>
          <h2 id="flash-sale-title" className="shop-section-heading">
            {t("shopHome.flashSale")}
          </h2>
          {sessions.length === 1 ? (
            <span className={styles.previewLabel}>{first.title}</span>
          ) : (
            <div className={styles.sessionChoices} role="group" aria-label={f("name")}>
              {sessions.map(([event]) => (
                <button
                  key={event.sessionId}
                  type="button"
                  aria-pressed={event.sessionId === first.sessionId}
                  title={event.title}
                  onClick={() => setPreferred(event.sessionId)}
                >
                  {event.title}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className={styles.controls}>
          <button
            type="button"
            aria-label={t("shopHome.flashPrevious")}
            disabled={!canScroll}
            onClick={() => carousel.current?.prev()}
          >
            <ChevronLeftIcon className="size-4 rtl:rotate-180" />
          </button>
          <button
            type="button"
            aria-label={t("shopHome.flashNext")}
            disabled={!canScroll}
            onClick={() => carousel.current?.next()}
          >
            <ChevronRightIcon className="size-4 rtl:rotate-180" />
          </button>
        </div>
      </header>
      <div className={styles.body}>
        <div className={styles.countdown}>
          <div className={styles.round}>{first.title}</div>
          <div className={styles.bolt}>
            <BoltIcon aria-hidden="true" className="size-10" />
          </div>
          <p className={styles.description}>{upcoming ? f("startsIn") : f("countdown")}</p>
          <FlashCountdown key={first.sessionId + ":" + deadline} durationSeconds={duration} />
        </div>
        <div className={styles.viewport}>
          <FlashLoop
            ref={carousel}
            key={cards.map((p) => p?.id ?? "empty").join(",")}
            cards={cards.map((product, index) => {
              const card = (
                <>
                  <ProductImage
                    src={product.pictureUrl}
                    alt={product.name}
                    width={138}
                    height={138}
                    className={styles.image}
                  />
                  <div className={styles.name}>{[product.name, product.skuName].join(" · ")}</div>
                  <p className={styles.productDescription}>
                    {product.remaining > 0
                      ? `${f("remaining")}: ${product.remaining}`
                      : f("soldOut")}
                  </p>
                  <div className={styles.prices}>
                    <span>{price(product.price)}</span>
                    <del>{price(product.ordinaryPrice)}</del>
                  </div>
                </>
              );
              return (
                <div key={product?.id ?? index} className={styles.slide}>
                  {product ? (
                    <PublicLink
                      href={flashBuyHref(product.productId, product.skuId)}
                      prefetch={false}
                      className={styles.card}
                      style={{ borderTopColor: colors[index % colors.length] }}
                    >
                      {card}
                    </PublicLink>
                  ) : (
                    <div
                      className={styles.card}
                      style={{ borderTopColor: colors[index % colors.length] }}
                    >
                      {card}
                    </div>
                  )}
                </div>
              );
            })}
          />
        </div>
      </div>
    </section>
  );
}
