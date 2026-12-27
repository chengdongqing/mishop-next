import Link from "next/link";
import type { ReactNode } from "react";

type Action = { href: string; label: string };
export default function HttpStatusPage({
  code,
  label,
  icon,
  title,
  description,
  primary,
  secondary,
  compact = false,
}: {
  code: 403 | 404;
  label: string;
  icon: ReactNode;
  title: string;
  description: string;
  primary: Action;
  secondary: Action;
  compact?: boolean;
}) {
  return (
    <section
      data-http-status={code}
      aria-labelledby={`http-status-title-${code}`}
      className={`flex items-center justify-center px-6 py-12 text-[var(--color-text-primary)] ${compact ? "min-h-[50vh]" : "min-h-screen"}`}
      style={{ backgroundColor: "var(--admin-workspace, var(--color-bg-secondary))" }}
    >
      <div className="w-full max-w-[440px] rounded-2xl border border-[var(--color-border)] bg-[var(--color-bg)] p-9 text-center shadow-sm">
        <div
          className="mx-auto grid size-16 place-items-center rounded-2xl text-[var(--action-text)]"
          style={{ backgroundColor: "var(--admin-active, var(--color-bg-secondary))" }}
        >
          {icon}
        </div>
        <p
          className="mt-5 text-xs font-semibold tracking-widest text-[var(--color-text-muted)]"
          dir="ltr"
        >
          {code} · {label}
        </p>
        <h1 id={`http-status-title-${code}`} className="mt-2 text-2xl font-semibold">
          {title}
        </h1>
        <p className="mt-3 text-sm leading-6 text-[var(--color-text-secondary)]">{description}</p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link
            href={secondary.href}
            className="rounded-lg border border-[var(--control-border)] px-4 py-2.5 text-sm text-[var(--color-text-primary)] hover:bg-[var(--color-bg-secondary)]"
          >
            {secondary.label}
          </Link>
          <Link
            href={primary.href}
            className="rounded-lg bg-[var(--action-bg)] px-4 py-2.5 text-sm font-semibold text-[var(--action-on-bg)] hover:bg-[var(--action-hover)]"
          >
            {primary.label}
          </Link>
        </div>
      </div>
    </section>
  );
}
