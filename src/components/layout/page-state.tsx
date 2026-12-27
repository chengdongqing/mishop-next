import Link from "next/link";
import type { ReactNode } from "react";

export default function PageState({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children?: ReactNode;
}) {
  return (
    <section className="mx-auto flex min-h-[45vh] max-w-xl flex-col items-center justify-center gap-4 px-5 py-16 text-center">
      <h1 className="text-2xl font-medium">{title}</h1>
      <p className="text-[var(--color-text-secondary)]">{description}</p>
      <div className="mt-3 flex flex-wrap items-center justify-center gap-6">
        {children}
        <Link className="hover:text-primary underline underline-offset-4" href="/">
          返回商城首页
        </Link>
      </div>
    </section>
  );
}
