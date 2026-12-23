import type { ReactNode } from "react";
import Link from "next/link";
import { ChevronRightIcon } from "@heroicons/react/24/outline";

export default function SectionHeader({
  title,
  href,
  children,
}: {
  title: string;
  href?: string;
  children?: ReactNode;
}) {
  return (
    <header className="flex min-h-[58px] flex-wrap items-center justify-between gap-x-4 gap-y-2 py-3">
      <h2 className="text-[length:var(--heading-section)] font-medium">{title}</h2>
      {href ? (
        <Link
          href={href}
          aria-label={`查看更多${title}`}
          className="hover:text-primary group flex items-center gap-1 text-[var(--color-text-secondary)]"
        >
          查看更多
          <span className="ml-1 flex size-5 items-center justify-center rounded-full bg-[#b0b0b0] text-white transition-colors group-hover:bg-[var(--color-primary)]">
            <ChevronRightIcon className="size-3" />
          </span>
        </Link>
      ) : (
        children
      )}
    </header>
  );
}
