"use client";
import {
  createContext,
  use,
  useCallback,
  type PropsWithChildren,
  type ComponentProps,
} from "react";
import Link from "next/link";
import type { Locale } from "@/types/common";
import { localizedPublicHref } from "@/modules/storefront/locale-path";
const Context = createContext<Locale | undefined>(undefined);
export function PublicRouteLocaleProvider({
  locale,
  children,
}: PropsWithChildren<{ locale?: Locale }>) {
  return <Context value={locale}>{children}</Context>;
}
export function usePublicHref() {
  const locale = use(Context);
  return useCallback(
    (href: string) => (locale ? localizedPublicHref(href, locale) : href),
    [locale],
  );
}
export function PublicLink({ href, ...props }: ComponentProps<typeof Link>) {
  const localize = usePublicHref();
  return <Link {...props} href={typeof href === "string" ? localize(href) : href} />;
}
export function PublicAnchor({ href, children, ...props }: ComponentProps<"a">) {
  const localize = usePublicHref();
  return (
    <a {...props} href={href ? localize(href) : undefined}>
      {children}
    </a>
  );
}
