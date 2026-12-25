"use client";
import { useShopT } from "@/i18n/shop/client";

import { ProductOrderBy } from "@/enums/product";
import { ArrowLongDownIcon } from "@heroicons/react/16/solid";
import clsx from "clsx";

interface Props {
  value: ProductOrderBy | undefined;
  hasKeyword?: boolean;
  onChange?: (value: ProductOrderBy) => void;
}

export default function Sorter({ value, hasKeyword = false, onChange }: Props) {
  const t = useShopT();
  const active = value ?? (hasKeyword ? ProductOrderBy.RELEVANCE : ProductOrderBy.NEWEST);
  const choices = hasKeyword
    ? [{ label: "shop.relevance" as const, type: ProductOrderBy.RELEVANCE }, ...options]
    : options;
  return (
    <div className="flex flex-wrap items-center gap-1">
      {choices.map((option) => (
        <button
          type="button"
          key={option.label}
          aria-pressed={option.type === active}
          className={clsx(
            "shop-option min-h-10 px-3 py-2 cursor-pointer text-[var(--color-text-primary)] hover:bg-[var(--shop-surface-soft)] select-none",
            {
              "text-primary": option.type === active,
            },
          )}
          onClick={() => onChange?.(option.type)}
        >
          {t(option.label)}
        </button>
      ))}
      <button
        type="button"
        aria-pressed={[ProductOrderBy.PRICE_ASC, ProductOrderBy.PRICE_DESC].includes(active)}
        className={clsx(
          "flex items-center shop-option min-h-10 px-3 py-2 cursor-pointer text-[var(--color-text-primary)] hover:bg-[var(--shop-surface-soft)] select-none",
          {
            "text-primary": [ProductOrderBy.PRICE_ASC, ProductOrderBy.PRICE_DESC].includes(active),
          },
        )}
        onClick={() => {
          const newValue =
            active === ProductOrderBy.PRICE_DESC
              ? ProductOrderBy.PRICE_ASC
              : ProductOrderBy.PRICE_DESC;
          onChange?.(newValue);
        }}
      >
        {t("shop.price")}
        <ArrowLongDownIcon
          className={clsx("ms-1 w-4 duration-200", {
            "rotate-180": active === ProductOrderBy.PRICE_ASC,
          })}
        />
      </button>
    </div>
  );
}

const options = [
  {
    label: "shop.new" as const,
    type: ProductOrderBy.NEWEST,
  },
  {
    label: "shop.sales" as const,
    type: ProductOrderBy.SELLING,
  },
  {
    label: "shop.rating" as const,
    type: ProductOrderBy.RATING,
  },
];
