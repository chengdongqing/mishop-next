"use client";
import clsx from "clsx";
import { useShopT } from "@/i18n/shop/client";
import type useSkus from "./useSkus";

export default function ProductSkus({
  categories,
  activeSkus,
  switchSku,
  attributeLabel,
  valueLabel,
}: ReturnType<typeof useSkus>) {
  const t = useShopT();
  return (
    <div>
      {categories.map((item) => (
        <div key={item.name} className={"mt-[26]"}>
          <div className={"mb-3 shop-section-heading"}>
            {t("shop.selectVariant", { name: attributeLabel(item.name) })}
          </div>
          <div className={"grid grid-cols-2 gap-3"}>
            {item.values.map((item1) => (
              <button
                type="button"
                key={item1}
                disabled={item.unavailable.includes(item1)}
                title={item.unavailable.includes(item1) ? t("shop.skuUnsupported") : undefined}
                aria-pressed={activeSkus[item.name] === item1}
                className={clsx(
                  "shop-option flex min-h-[44px] px-3 py-2 cursor-pointer items-center justify-center border-1 text-base duration-200 ease-in-out select-none",
                  "enabled:hover:text-primary enabled:hover:border-[var(--action-text)] disabled:cursor-not-allowed disabled:border-[var(--color-border)] disabled:text-[var(--control-disabled-text)]",
                  activeSkus[item.name] === item1
                    ? "text-primary border-[var(--color-primary)]"
                    : "border-primary text-[var(--color-text-muted)]",
                )}
                onClick={() => switchSku(item.name, item1)}
              >
                {valueLabel(item.name, item1)}
                {item.soldOut.includes(item1) && (
                  <span className="ms-2 text-xs">{t("shop.outOfStock")}</span>
                )}
              </button>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}
