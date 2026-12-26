"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { useMemo } from "react";
import { useAdminT } from "@/i18n/admin/client";
import { useLocale } from "next-intl";
import styles from "./styles.module.css";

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
      aria-label={t("common.pagination")}
      className={clsx(
        "flex flex-wrap items-center justify-center gap-2.5",
        compact ? styles.compact : "py-7",
      )}
    >
      {showTotal && (
        <span className="me-1 text-xs text-neutral-600">
          {t("common.total", { n: format.format(totalSize) })}
        </span>
      )}
      <button
        type="button"
        className={styles.item}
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
              className={clsx(styles.item, page === current && styles.active)}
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
        className={styles.item}
        disabled={current >= pages}
        aria-label={t("common.next")}
        onClick={() => handleChange(current + 1)}
      >
        <ChevronRightIcon className="size-5 rtl:rotate-180" />
      </button>
    </nav>
  );
}
