import { getShopT } from "@/i18n/shop/server";
import { createShopT } from "@/i18n/shop/messages";
import type { Locale } from "@/types/common";

interface Props {
  positiveCount: number;
  positiveRate: number;
  locale?: Locale;
}

export default async function SatisfactionLevel({ positiveCount, positiveRate, locale }: Props) {
  const t = locale ? createShopT(locale) : await getShopT();
  const percentage = Math.min(100, Math.max(0, positiveRate));
  return (
    <section className="shop-panel space-y-5 p-6">
      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1">
        <span className="text-primary text-4xl font-semibold tabular-nums">{positiveCount}</span>
        <span className="text-sm text-[var(--color-text-secondary)]">
          {t("shop.satisfiedCount")}
        </span>
      </div>
      <div className="space-y-2">
        <div className="flex items-center justify-between gap-3 text-sm">
          <span className="font-medium text-[var(--color-text-secondary)]">
            {t("shop.satisfaction")}
          </span>
          <span className="text-lg font-semibold tabular-nums text-[var(--color-success)]">
            {percentage}%
          </span>
        </div>
        <div
          role="progressbar"
          aria-label={t("shop.satisfaction")}
          aria-valuenow={percentage}
          aria-valuemin={0}
          aria-valuemax={100}
          className="h-2.5 overflow-hidden rounded-full bg-[var(--color-bg-secondary)]"
        >
          <div
            className="h-full rounded-full bg-[var(--color-success)]"
            style={{ width: `${percentage}%` }}
          />
        </div>
      </div>
    </section>
  );
}
