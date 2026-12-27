import type { ComponentPropsWithoutRef, ElementType } from "react";

type Props<T extends ElementType> = {
  as?: T;
  accent?: "subtle" | "primary";
  className?: string;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "className">;

/** Shared visual shell. Native links and Ant Design radio groups retain their
 * own routing, selection, accessibility and keyboard semantics. */
export default function SegmentedControl<T extends ElementType = "div">({
  as,
  accent = "subtle",
  className,
  ...props
}: Props<T>) {
  const Component: ElementType = as ?? "div";
  return <Component {...props} data-shop-segmented={accent} className={className} />;
}
