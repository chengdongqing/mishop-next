"use client";

import Link from "next/link";
import { usePathname, useRouter, useSelectedLayoutSegment } from "next/navigation";
import type { ComponentProps } from "react";
import { ActivityFlow, useRetainedDetail, useReturnNavigation, type FlowProps } from "./core";
export { useListDetailScope, useRetainedDetail } from "./core";

export function ListDetailFlow(props: FlowProps) {
  const slot = useSelectedLayoutSegment("detail");
  const pathname = usePathname();
  return <ActivityFlow {...props} pathname={pathname} intercepted={!!slot} />;
}

/** Intercepted details return to the exact history entry; direct URLs retain
 * their ordinary, safe list link. */
export function DetailReturnLink(props: ComponentProps<typeof Link>) {
  const active = useRetainedDetail();
  return active ? <InterceptedReturnLink {...props} /> : <Link {...props} />;
}
function InterceptedReturnLink({ onClick, ...props }: ComponentProps<typeof Link>) {
  const router = useRouter();
  return (
    <Link
      {...props}
      onClick={(event) => {
        onClick?.(event);
        if (
          event.defaultPrevented ||
          event.metaKey ||
          event.ctrlKey ||
          event.shiftKey ||
          event.altKey ||
          event.button !== 0
        )
          return;
        event.preventDefault();
        router.back();
      }}
    />
  );
}

/** A form's cancel/save callback returns to the retained list when present. */
export function useReturnToList(fallback: string) {
  return useReturnNavigation(useRouter(), fallback);
}
