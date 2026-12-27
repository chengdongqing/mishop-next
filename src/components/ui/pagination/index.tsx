"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "@heroicons/react/24/outline";
import clsx from "clsx";
import { Select } from "antd";
import { useAdminT } from "@/i18n/admin/client";
import { useLocale } from "next-intl";
import { useRouter } from "next/navigation";
import { pageHref } from "@/lib/query";
import { useRouteLoading } from "./route-loading";

export interface PaginationProps {
  current?: number;
  pageSize?: number;
  total?: number;
  compact?: boolean;
  showTotal?: boolean;
  showSizeChanger?: boolean;
  pageSizeOptions?: readonly number[];
  disabled?: boolean;
  onChange?(page: number, pageSize: number): void;
}

export default function Pagination({
  current = 1,
  pageSize = 10,
  total = 0,
  compact = false,
  showTotal = false,
  showSizeChanger = false,
  pageSizeOptions = [10, 20, 50, 100],
  disabled = false,
  onChange,
}: PaginationProps) {
  const t = useAdminT();
  const locale = useLocale();
  const format = new Intl.NumberFormat(locale, { useGrouping: false });
  const size = Number.isSafeInteger(pageSize) && pageSize > 0 ? pageSize : 10;
  const count = Number.isSafeInteger(total) && total > 0 ? total : 0;
  const page = Number.isSafeInteger(current) && current > 0 ? current : 1;
  const pages = Math.ceil(count / size);
  const middleCount = compact ? 3 : 5;
  const start = Math.max(2, Math.min(page - Math.floor(middleCount / 2), pages - middleCount));
  const end = Math.min(pages - 1, start + middleCount - 1);
  const middlePages = Array.from({ length: Math.max(0, end - start + 1) }, (_, i) => start + i);
  const sizes = [...new Set([size, ...pageSizeOptions])]
    .filter((value) => Number.isSafeInteger(value) && value > 0)
    .sort((a, b) => a - b);

  function handleChange(next: number) {
    if (!disabled && Number.isSafeInteger(next) && next >= 1 && next <= pages && next !== page) {
      onChange?.(next, size);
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
          ...(start > 2 && middlePages.length ? ["before"] : []),
          ...middlePages,
          ...(end < pages - 1 && middlePages.length ? ["after"] : []),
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
          {t("common.total", { n: format.format(count) })}
        </span>
      )}
      <button
        type="button"
        className={clsx(itemClassName, idleClassName, hoverClassName)}
        disabled={disabled || !pages || page <= 1}
        aria-label={t("common.previous")}
        onClick={() => handleChange(Math.min(page - 1, pages))}
      >
        <ChevronLeftIcon className="size-5 rtl:rotate-180" />
      </button>
      <div
        className={clsx(
          "flex flex-wrap items-center justify-center",
          compact ? "gap-1.5" : "gap-2.5",
        )}
      >
        {numbers.map((page) =>
          typeof page === "number" ? (
            <button
              type="button"
              key={page}
              aria-current={page === current ? "page" : undefined}
              disabled={disabled}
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
        disabled={disabled || page >= pages}
        aria-label={t("common.next")}
        onClick={() => handleChange(page + 1)}
      >
        <ChevronRightIcon className="size-5 rtl:rotate-180" />
      </button>
      {showSizeChanger && (
        <Select<number>
          aria-label={t("common.pageSize")}
          className="max-w-full"
          size={compact ? "middle" : "large"}
          disabled={disabled}
          value={size}
          virtual={false}
          options={sizes.map((value) => ({
            value,
            label: t("common.itemsPerPage", { n: format.format(value) }),
          }))}
          onChange={(next) => {
            if (sizes.includes(next) && next !== size) onChange?.(1, next);
          }}
        />
      )}
    </nav>
  );
}

/** URL-backed lists and local result grids share the same accessible controls. */
export function RoutePagination({
  href,
  replace = false,
  scroll = false,
  explicitFirst = false,
  ...props
}: Omit<PaginationProps, "onChange" | "showSizeChanger"> & {
  href: string;
  replace?: boolean;
  scroll?: boolean;
  explicitFirst?: boolean;
}) {
  const router = useRouter();
  const loading = useRouteLoading();
  return (
    <Pagination
      {...props}
      disabled={props.disabled || loading?.pending}
      onChange={(page) => {
        const next = pageHref(href, page, explicitFirst);
        const navigate = () => {
          if (replace) router.replace(next, { scroll });
          else router.push(next, { scroll });
        };
        if (loading) loading.start(navigate);
        else navigate();
      }}
    />
  );
}
