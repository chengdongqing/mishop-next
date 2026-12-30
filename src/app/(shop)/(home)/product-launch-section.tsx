"use client";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { useLocale } from "next-intl";
import { PublicLink } from "@/contexts/public-route-locale";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";
import { listProductLaunches } from "@/app/(shop)/promotion-actions";
import { launchT } from "@/i18n/product-launch/messages";
import type { LaunchCard } from "@/modules/product-launch/read";
import ProductImage from "@/components/ui/product-image";
import { RocketLaunchIcon } from "@heroicons/react/24/outline";

export function useLaunchClock(
  serverNow: number,
  receivedAt: number,
  deadline: number,
  enabled = true,
  onExpire?: () => void,
) {
  const [now, setNow] = useState(() => serverNow + Math.max(0, Date.now() - receivedAt));
  useEffect(() => {
    if (!enabled) return;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function update() {
      const n = serverNow + Math.max(0, Date.now() - receivedAt);
      setNow(n);
      if (n >= deadline) {
        onExpire?.();
        return;
      }
      timer = setTimeout(update, Math.min(1000, Math.max(1, deadline - n)));
    }
    update();
    return () => {
      if (timer !== undefined) clearTimeout(timer);
    };
  }, [serverNow, receivedAt, deadline, enabled, onExpire]);
  return Math.max(now, serverNow);
}
const countdown = (ms: number, locale: string) => {
  const n = Math.max(0, Math.ceil(ms / 1000)),
    d = Math.floor(n / 86400),
    h = String(Math.floor((n % 86400) / 3600)).padStart(2, "0"),
    m = String(Math.floor((n % 3600) / 60)).padStart(2, "0"),
    s = String(n % 60).padStart(2, "0");
  const days = d
    ? new Intl.NumberFormat(locale, { style: "unit", unit: "day", unitDisplay: "narrow" }).format(
        d,
      ) + " "
    : "";
  return days + h + ":" + m + ":" + s;
};
export function LaunchCountdown({
  startsAt,
  serverNow,
  receivedAt,
  onExpire,
}: {
  startsAt: number;
  serverNow: number;
  receivedAt: number;
  onExpire?: () => void;
}) {
  const locale = useLocale();
  const t = launchT(locale);
  const now = useLaunchClock(serverNow, receivedAt, startsAt, startsAt > serverNow, onExpire);
  return (
    <span className="font-mono tabular-nums" aria-live="off">
      {now < startsAt ? countdown(startsAt - now, locale) : t("open")}
    </span>
  );
}
const SharedClock = createContext(0);
function LaunchTicker({
  serverNow,
  receivedAt,
  deadline,
  children,
}: PropsWithChildren<{ serverNow: number; receivedAt: number; deadline: number }>) {
  const now = useLaunchClock(serverNow, receivedAt, deadline, deadline > serverNow);
  return <SharedClock value={now}>{children}</SharedClock>;
}
function CardCountdown({ startsAt }: { startsAt: number }) {
  const locale = useLocale();
  const t = launchT(locale);
  const now = use(SharedClock);
  return (
    <span className="font-mono tabular-nums">
      {now < startsAt ? countdown(startsAt - now, locale) : t("open")}
    </span>
  );
}
export default function ProductLaunchSection() {
  const locale = useLocale(),
    t = launchT(locale);
  const [state, setState] = useState<{ rows: LaunchCard[]; receivedAt: number }>({
    rows: [],
    receivedAt: 0,
  });
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [],
  );
  const refresh = useCallback(async () => {
    const current = generation.current;
    try {
      const rows = await listProductLaunches(locale);
      if (current === generation.current) setState({ rows, receivedAt: Date.now() });
    } catch {
      if (current === generation.current) setState({ rows: [], receivedAt: 0 });
    }
  }, [locale]);
  // Launches also cross a scheduled time boundary without an admin change.
  // Keep the existing one-minute reconciliation as a safety check even while connected.
  useRealtimeInvalidation("storefront", refresh, { fallbackMs: 60000, connectedMs: 60000 });
  if (!state.rows.length) return null;
  return (
    <section
      className="w-primary my-6"
      aria-labelledby="product-launch-heading"
      data-product-launch
    >
      <h2 id="product-launch-heading" className="shop-section-heading flex items-center gap-2 mb-3">
        <RocketLaunchIcon className="size-6 text-primary" />
        {t("title")}
      </h2>
      <LaunchTicker
        serverNow={state.rows[0].serverNow}
        receivedAt={state.receivedAt}
        deadline={Math.max(...state.rows.map((r) => r.startsAt))}
      >
        <div className="flex gap-4 overflow-x-auto pb-2 snap-x">
          {state.rows.map((r) => (
            <PublicLink
              key={r.id}
              href={`/products/${encodeURIComponent(r.slug ?? String(r.id))}/buy`}
              prefetch={false}
              aria-label={r.name}
              className="snap-start shrink-0 w-64 rounded-xl border border-[var(--color-border)] bg-[var(--color-bg)] overflow-hidden shadow-sm hover:shadow-md transition"
            >
              <div className="h-1 bg-[var(--color-primary)]" />
              <div className="p-4 flex flex-col gap-2">
                <div className="flex justify-between items-center text-xs text-primary font-medium">
                  <span>{t("title")}</span>
                  <CardCountdown startsAt={r.startsAt} />
                </div>
                <ProductImage
                  src={r.pictureUrl}
                  alt={r.name}
                  width={200}
                  height={160}
                  className="h-40 w-full object-contain"
                />
                <h3 className="font-semibold truncate">{r.name}</h3>
                <p className="text-sm text-[var(--color-text-muted)]">
                  {t("time")}: {new Date(r.startsAt).toLocaleString(locale)}
                </p>
              </div>
            </PublicLink>
          ))}
        </div>
      </LaunchTicker>
    </section>
  );
}
