import type { ReactNode } from "react";
import { PublicLink as Link } from "@/contexts/public-route-locale";
import { ChevronRightIcon } from "@heroicons/react/24/outline";

export default function SectionHeader({
  title,
  href,
  children,
  moreLabel,
}: {
  title: string;
  href?: string;
  moreLabel: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex min-h-[58px] flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <h2 className="shop-section-heading">{title}</h2>
      {href ? (
        <Link
          href={href}
          aria-label={`${moreLabel} · ${title}`}
          className="shop-option group flex items-center gap-1 px-3 py-2 text-sm font-medium text-[var(--color-text-secondary)] hover:bg-[var(--shop-surface-soft)] hover:text-primary"
        >
          {moreLabel}
          <span className="ms-1 flex size-5 items-center justify-center rounded-full bg-[var(--shop-surface-soft)] transition-colors group-hover:text-primary">
            <ChevronRightIcon className="size-3 rtl:rotate-180" />
          </span>
        </Link>
      ) : (
        children
      )}
    </header>
  );
}
