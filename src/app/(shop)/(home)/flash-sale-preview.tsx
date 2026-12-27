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
import FlashCountdown from "./flash-countdown";
import { nextFlashBoundary, selectedFlashSession, visibleFlashSessions } from "./flash-sessions";

const surface =
  "flex min-h-[286px] flex-col items-center justify-center overflow-hidden rounded-xl border border-[var(--color-border)] border-t-2";
const cardClass =
  surface +
  " h-[286px] bg-[var(--color-bg)] px-3 py-[18px] text-center text-[var(--color-text-primary)] no-underline transition-[box-shadow,transform] duration-200";
const arrowClass =
  "grid h-[30px] w-[34px] cursor-pointer place-items-center rounded-[7px] border border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)] transition-[color,border-color] duration-200 enabled:hover:border-[var(--color-primary)] enabled:hover:text-[var(--action-text)] disabled:cursor-default disabled:opacity-35";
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
    <section
      className="mx-auto mt-[18px] mb-6 w-[min(var(--width-primary),calc(100%_-_24px))]"
      aria-labelledby="flash-sale-title"
      data-flash-sale
    >
      <header className="flex items-center justify-between gap-3 pt-2 pb-3.5">
        <div className="flex min-w-0 flex-wrap items-center gap-3">
          <h2 id="flash-sale-title" className="shop-section-heading">
            {t("shopHome.flashSale")}
          </h2>
          {sessions.length === 1 ? (
            <span className="rounded-[6px] bg-[var(--color-bg-secondary)] px-[9px] py-1 text-[12px] text-[var(--color-text-muted)]">
              {first.title}
            </span>
          ) : (
            <div
              className="flex min-w-0 max-w-full items-center gap-1.5 overflow-x-auto p-0.5"
              role="group"
              aria-label={f("name")}
            >
              {sessions.map(([event]) => (
                <button
                  key={event.sessionId}
                  type="button"
                  aria-pressed={event.sessionId === first.sessionId}
                  className="max-w-[240px] shrink-0 cursor-pointer truncate rounded-[6px] border border-transparent bg-[var(--color-bg-secondary)] px-[9px] py-1 text-[12px] text-[var(--color-text-secondary)] hover:border-[var(--color-primary)] hover:text-[var(--action-text)] aria-pressed:border-[var(--color-primary)] aria-pressed:[background:color-mix(in_srgb,var(--color-primary)_9%,var(--color-bg))] aria-pressed:text-[var(--action-text)] focus-visible:outline-2 focus-visible:outline-[var(--color-primary)] focus-visible:outline-offset-1"
                  title={event.title}
                  onClick={() => setPreferred(event.sessionId)}
                >
                  {event.title}
                </button>
              ))}
            </div>
          )}
        </div>
        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            aria-label={t("shopHome.flashPrevious")}
            disabled={!canScroll}
            className={arrowClass}
            onClick={() => carousel.current?.prev()}
          >
            <ChevronLeftIcon className="size-4 rtl:rotate-180" />
          </button>
          <button
            type="button"
            aria-label={t("shopHome.flashNext")}
            disabled={!canScroll}
            className={arrowClass}
            onClick={() => carousel.current?.next()}
          >
            <ChevronRightIcon className="size-4 rtl:rotate-180" />
          </button>
        </div>
      </header>
      <div className="grid grid-cols-[minmax(190px,234px)_minmax(0,1fr)] gap-[var(--grid-gap)]">
        <div
          className={
            surface +
            " gap-[15px] border-t-[#e53935] px-2.5 py-[22px] [background:color-mix(in_srgb,var(--color-bg)_91%,#e53935)]"
          }
        >
          <div className="text-[22px] font-semibold text-[var(--color-error)]">{first.title}</div>
          <div className="grid size-[68px] place-items-center rounded-full [background:color-mix(in_srgb,var(--color-bg)_84%,#e53935)] text-[var(--color-error)]">
            <BoltIcon aria-hidden="true" className="size-10" />
          </div>
          <p className="text-[13px] text-[var(--color-text-secondary)]">
            {upcoming ? f("startsIn") : f("countdown")}
          </p>
          <FlashCountdown key={first.sessionId + ":" + deadline} durationSeconds={duration} />
        </div>
        <div className="mx-[-7px] min-w-0">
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
                    className="mb-3.5 rounded-lg"
                  />
                  <div className="max-w-full truncate text-[15px] font-medium">
                    {[product.name, product.skuName].join(" · ")}
                  </div>
                  <p className="mt-[5px] mb-[11px] max-w-full truncate text-[12px] text-[var(--color-text-muted)]">
                    {product.remaining > 0
                      ? `${f("remaining")}: ${product.remaining}`
                      : f("soldOut")}
                  </p>
                  <div className="flex flex-wrap items-center justify-center gap-1.5">
                    <span className="text-[17px] font-semibold text-[var(--action-text)]">
                      {price(product.price)}
                    </span>
                    <del className="text-[12px] text-[var(--color-text-muted)]">
                      {price(product.ordinaryPrice)}
                    </del>
                  </div>
                </>
              );
              return (
                <div key={product?.id ?? index} className="px-[7px] py-px">
                  {product ? (
                    <PublicLink
                      href={flashBuyHref(product.productId, product.skuId)}
                      prefetch={false}
                      className={cardClass + " hover:shadow-[var(--shadow-card)]"}
                      style={{ borderTopColor: colors[index % colors.length] }}
                    >
                      {card}
                    </PublicLink>
                  ) : (
                    <div
                      className={cardClass}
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
