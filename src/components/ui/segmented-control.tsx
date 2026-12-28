"use client";

import { Radio } from "antd";
import { useRouter } from "next/navigation";
import { useRouteLoading } from "./pagination/route-loading";
import {
  useLayoutEffect,
  useOptimistic,
  useRef,
  useTransition,
  type ComponentPropsWithoutRef,
  type ElementType,
  type ReactNode,
} from "react";

type Props<T extends ElementType> = {
  as?: T;
  className?: string;
} & Omit<ComponentPropsWithoutRef<T>, "as" | "className">;

/** Shared visual shell. Native links and Ant Design radio groups retain their
 * selection, routing and keyboard semantics. One indicator follows the actual
 * selected element, including RTL and responsive widths. */
export default function SegmentedControl<T extends ElementType = "div">({
  as,
  className,
  ...props
}: Props<T>) {
  const Component: ElementType = as ?? "div";
  const root = useRef<HTMLElement>(null);
  useLayoutEffect(() => {
    const element = root.current;
    if (!element) return;
    const measure = () => {
      const selected = element.querySelector<HTMLElement>(
        ":scope > [aria-current='page'], :scope > [aria-pressed='true'], :scope > .ant-radio-button-wrapper-checked",
      );
      if (!selected) {
        delete element.dataset.segmentReady;
        return;
      }
      const outerRect = element.getBoundingClientRect(),
        innerRect = selected.getBoundingClientRect();
      if (!innerRect.width || !innerRect.height) return;
      element.style.setProperty("--segment-left", `${innerRect.left - outerRect.left}px`);
      element.style.setProperty("--segment-top", `${innerRect.top - outerRect.top}px`);
      element.style.setProperty("--segment-width", `${innerRect.width}px`);
      element.style.setProperty("--segment-height", `${innerRect.height}px`);
      element.dataset.segmentReady = "true";
    };
    measure();
    const observer = new MutationObserver(measure);
    observer.observe(element, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["class", "aria-current", "aria-checked", "aria-pressed"],
    });
    const resize = typeof ResizeObserver !== "undefined" ? new ResizeObserver(measure) : undefined;
    resize?.observe(element);
    return () => {
      observer.disconnect();
      resize?.disconnect();
    };
  }, []);
  return <Component {...props} ref={root} data-shop-segmented="" className={className} />;
}

/** A route-backed filter is the exact same radio-button segmented control.
 * Only the selected value's URL changes; no per-page visual or motion variant. */
export function RouteSegmentedControl({
  value,
  options,
  className,
  label,
  replace = false,
}: {
  value: string;
  options: { value: string; label: ReactNode; href: string }[];
  className?: string;
  label: string;
  replace?: boolean;
}) {
  const router = useRouter();
  const [selected, select] = useOptimistic(value);
  const [, start] = useTransition();
  const loading = useRouteLoading();
  return (
    <SegmentedControl
      as={Radio.Group}
      aria-label={label}
      className={className}
      optionType="button"
      buttonStyle="solid"
      value={selected}
      options={options.map(({ value, label }) => ({ value, label }))}
      onChange={(event) => {
        const next = options.find((option) => option.value === event.target.value);
        if (
          !next ||
          !window.dispatchEvent(new Event("mishop:admin-before-navigate", { cancelable: true }))
        )
          return;
        start(() => {
          select(next.value);
          const navigate = () =>
            replace
              ? router.replace(next.href, { scroll: false })
              : router.push(next.href, { scroll: false });
          if (loading) loading.start(navigate);
          else navigate();
        });
      }}
    />
  );
}
