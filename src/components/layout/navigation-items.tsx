import clsx from "clsx";
import { ReactNode } from "react";
export function NavItem({
  title,
  href,
  target,
  className,
  isCartHeader,
}: {
  title: ReactNode;
  href?: string;
  target?: string;
  className?: string;
  isCartHeader?: boolean;
}) {
  return (
    <li className={className}>
      <a
        href={href}
        target={target}
        rel={"nofollow"}
        className={clsx(
          "cursor-pointer leading-[40px]",
          isCartHeader ? "hover:text-primary text-[var(--color-text-muted)]" : "hover:text-white",
        )}
      >
        {title}
      </a>
    </li>
  );
}

export function Sep({ isCartHeader }: { isCartHeader?: boolean }) {
  return (
    <li
      aria-hidden="true"
      className={clsx("mx-1.5", isCartHeader ? "text-[#b0b0b0]" : "text-[#424242]")}
    >
      |
    </li>
  );
}
