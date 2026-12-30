"use client";
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { useLocale } from "next-intl";
import type { CartProduct } from "@/types/product";
import { flashT } from "@/i18n/flash-sale/messages";

const Clock = createContext<number | null>(null);
type Timing = NonNullable<CartProduct["flashTiming"]>;
export function remainingSeconds(timing: Timing, now: number | null) {
  if (now == null || timing.receivedAt == null)
    return Math.max(0, Math.ceil((timing.endsAt - timing.serverNow) / 1000));
  return Math.max(
    0,
    Math.ceil((timing.endsAt - timing.serverNow - Math.max(0, now - timing.receivedAt)) / 1000),
  );
}
export function countdownText(seconds: number) {
  const parts = [Math.floor(seconds / 3600), Math.floor((seconds % 3600) / 60), seconds % 60];
  return parts.map((n) => String(n).padStart(2, "0")).join(":");
}
/** One timer for the entire cart, subscriptions only in countdown cells. */
export function CartFlashClock({
  products,
  refresh,
  children,
}: PropsWithChildren<{ products: CartProduct[]; refresh: () => Promise<void> }>) {
  const [now, setNow] = useState<number | null>(null);
  const requested = useRef(new Map<string, number>());
  useEffect(() => {
    const timed = products.filter(
      (p) => !p.skuDeleted && p.flashTiming && p.flashItemId && !p.flashReprice,
    );
    if (!timed.length) return;
    let pending = false;
    function tick() {
      if (document.visibilityState === "hidden") return;
      const time = Date.now();
      setNow(time);
      if (pending) return;
      let expired = false;
      for (const p of timed) {
        const timing = p.flashTiming!;
        const key = [p.flashItemId, timing.endsAt, timing.serverNow].join(":");
        if (
          remainingSeconds(timing, time) === 0 &&
          time - (requested.current.get(key) ?? -Infinity) >= 10000
        ) {
          requested.current.set(key, time);
          expired = true;
        }
      }
      if (expired && !pending) {
        pending = true;
        void refresh()
          .catch(() => {})
          .finally(() => {
            pending = false;
          });
      }
    }
    function visible() {
      if (document.visibilityState !== "hidden") tick();
    }
    tick();
    const timer = setInterval(tick, 1000);
    document.addEventListener("visibilitychange", visible);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", visible);
    };
  }, [products, refresh]);
  return <Clock.Provider value={now}>{children}</Clock.Provider>;
}
export function CartFlashCountdown({ product }: { product: CartProduct }) {
  const now = useContext(Clock);
  const t = flashT(useLocale());
  if (!product.flashTiming || product.flashReprice) return null;
  const remaining = remainingSeconds(product.flashTiming, now);
  return (
    <span className="mt-1 inline-flex flex-wrap items-baseline gap-1 rounded-md bg-[color-mix(in_srgb,var(--action-text)_9%,var(--color-bg))] px-2 py-1 text-xs font-medium text-[var(--action-text)]">
      {remaining > 0 ? t("cartEndsIn") : t("cartCheckingPrice")}
      {remaining > 0 && (
        <bdi role="timer" aria-live="off" className="font-mono tabular-nums" dir="ltr">
          {countdownText(remaining)}
        </bdi>
      )}
    </span>
  );
}
