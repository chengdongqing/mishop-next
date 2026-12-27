"use client";
import { useLocale } from "next-intl";
import { useShopT } from "@/i18n/shop/client";

import useToggle from "@/hooks/useToggle";
import { ChevronDownIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";

interface Props {
  label: string;
  options: {
    id: number;
    name: string;
    count?: number;
  }[];
  value: number | undefined;
  onChange?: (value: number | undefined) => void;
}

export default function FilterBar({ label, options, value, onChange }: Props) {
  const t = useShopT();
  const locale = useLocale();
  const [expanded, toggleExpanded] = useToggle();

  const choices = [{ id: undefined, name: t("shop.all"), count: undefined }, ...options];
  return (
    <div className="flex items-start">
      <div className="shrink-0 leading-[48px] font-medium text-[var(--color-text-secondary)] w-[124px]">
        {label}
      </div>
      <ul aria-label={label} className="grid min-w-0 flex-1 grid-cols-7 gap-x-1">
        {choices.map((item, i) => (
          <li key={item.id ?? "all"} className={clsx("shrink-0", !expanded && i >= 7 && "hidden")}>
            <button
              type="button"
              aria-pressed={value === item.id}
              className="shop-option min-h-10 my-1 max-w-full cursor-pointer whitespace-normal px-2 py-1 text-start hover:text-primary aria-pressed:font-medium"
              onClick={() => onChange?.(item.id)}
            >
              {item.name}
              {item.count !== undefined && (
                <span className="ms-1 text-xs text-[var(--color-text-muted)]">
                  ({new Intl.NumberFormat(locale).format(item.count)})
                </span>
              )}
            </button>
          </li>
        ))}
      </ul>
      <div className="w-[72px] shrink-0">
        {choices.length > 7 && (
          <button
            type="button"
            aria-expanded={expanded}
            className="flex h-12 cursor-pointer items-center text-[var(--color-text-muted)]"
            onClick={toggleExpanded}
          >
            {expanded ? t("shop.collapse") : t("shop.more")}
            <ChevronDownIcon className={clsx("ms-1 size-4 shrink-0", expanded && "rotate-180")} />
          </button>
        )}
      </div>
    </div>
  );
}
