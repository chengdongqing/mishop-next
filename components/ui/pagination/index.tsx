"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useMemo } from "react";
import { useAdminT } from "@/i18n/admin/client";
import { useLocale } from "next-intl";

interface Props {
  current?: number;
  pageSize?: number;
  totalSize?: number;
  compact?: boolean;
  showTotal?: boolean;

  onChange?(page: number): void;
}

export default function Pagination({
  current = 1,
  pageSize = 10,
  totalSize = 10,
  compact = false,
  showTotal = false,
  onChange,
}: Props) {
  const t = useAdminT(),
    locale = useLocale();
  const format = new Intl.NumberFormat(locale, { useGrouping: false });
  const pages = useMemo(() => {
    return totalSize > 0 ? Math.ceil(totalSize / pageSize) : 0;
  }, [pageSize, totalSize]);

  const middlePages = useMemo(() => {
    if (pages <= 2) {
      return [];
    }

    let startPage = current - 2;
    let endPage = current + 2;

    if (startPage <= 1) {
      endPage -= startPage - 2;
      startPage = 2;
    }
    if (endPage >= pages) {
      startPage -= endPage - pages + 1;
      endPage = pages - 1;
    }

    startPage = Math.max(startPage, 2);
    endPage = Math.min(endPage, pages - 1);

    const items = [];
    for (let i = startPage; i <= endPage; i++) {
      items.push(i);
    }
    return items;
  }, [current, pages]);

  const hasPrevMore = useMemo(() => {
    return middlePages.length > 0 && middlePages[0] > 2;
  }, [middlePages]);

  const hasNextMore = useMemo(() => {
    return middlePages.length > 0 && middlePages[middlePages.length - 1] < pages - 1;
  }, [middlePages, pages]);

  function handleChange(page: number) {
    if (Number.isInteger(page) && page >= 1 && page <= pages && page !== current) {
      onChange?.(page);
    }
  }

  const itemClassName = clsx(
    "flex select-none items-center justify-center border font-medium transition-[background-color,border-color,color] duration-150 disabled:cursor-default disabled:opacity-40",
    compact
      ? "h-8 min-w-8 rounded-[6px] px-1 text-[13px]"
      : "h-10 min-w-10 rounded-lg px-2 text-[15px]",
  );
  const idleClassName =
    "cursor-pointer border-[var(--color-border)] bg-[var(--color-bg)] text-[var(--color-text-secondary)]";
  const hoverClassName = compact
    ? "enabled:hover:border-[var(--color-primary)] enabled:hover:bg-[var(--color-bg-secondary)] enabled:hover:text-[var(--action-text)]"
    : "enabled:hover:border-[#757575] enabled:hover:bg-[#757575] enabled:hover:text-white";
  const activeClassName = compact
    ? "cursor-default border-[var(--action-bg)] bg-[var(--action-bg)] text-white"
    : "cursor-default border-[#757575] bg-[#757575] text-white";

  const numbers =
    pages === 0
      ? []
      : [
          1,
          ...(hasPrevMore ? ["before"] : []),
          ...middlePages,
          ...(hasNextMore ? ["after"] : []),
          ...(pages > 1 ? [pages] : []),
        ];
  return (
    <nav
      data-shop-pagination
      aria-label={t("common.pagination")}
      className={clsx(
        "flex flex-wrap items-center justify-center",
        compact ? "gap-1.5" : "gap-2.5 py-7",
      )}
    >
      {showTotal && (
        <span className="me-1 text-xs text-[var(--color-text-secondary)]">
          {t("common.total", { n: format.format(totalSize) })}
        </span>
      )}
      <button
        type="button"
        className={clsx(itemClassName, idleClassName, hoverClassName)}
        disabled={current <= 1}
        aria-label={t("common.previous")}
        onClick={() => handleChange(current - 1)}
      >
        <ChevronLeftIcon className="size-5 rtl:rotate-180" />
      </button>
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {numbers.map((page) =>
          typeof page === "number" ? (
            <button
              type="button"
              key={page}
              aria-current={page === current ? "page" : undefined}
              className={clsx(
                itemClassName,
                page === current ? activeClassName : clsx(idleClassName, hoverClassName),
              )}
              onClick={() => handleChange(page)}
            >
              {format.format(page)}
            </button>
          ) : (
            <span key={page} aria-hidden>
              …
            </span>
          ),
        )}
      </div>

      <button
        type="button"
        className={clsx(itemClassName, idleClassName, hoverClassName)}
        disabled={current >= pages}
        aria-label={t("common.next")}
        onClick={() => handleChange(current + 1)}
      >
        <ChevronRightIcon className="size-5 rtl:rotate-180" />
      </button>
    </nav>
  );
}
