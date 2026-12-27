"use client";

import Link from "next/link";
import { usePathname, useRouter, useSelectedLayoutSegment } from "next/navigation";
import {
  Activity,
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  type ComponentProps,
  type ReactNode,
} from "react";

const DetailFlowContext = createContext<boolean | null>(null);
export const useListDetailScope = () => useContext(DetailFlowContext) !== null;

function PreserveListScroll({ children }: { children: ReactNode }) {
  const position = useRef<number | null>(null);
  useLayoutEffect(() => {
    if (position.current !== null) window.scrollTo({ top: position.current, behavior: "instant" });
    return () => {
      position.current = window.scrollY;
    };
  }, []);
  return children;
}

/** A parallel detail slot retains only the originating list. Leaving the list
 * layout releases it; static actions are not cached. */
export function ListDetailFlow({
  children,
  detail,
  staticActions = [],
}: {
  children: ReactNode;
  detail: ReactNode;
  staticActions?: readonly string[];
}) {
  const slot = useSelectedLayoutSegment("detail");
  const active = !!slot && /^\d+$/.test(slot);
  const pathname = usePathname();
  const staticAction = !!slot && staticActions.includes(pathname.split("/").at(-1) ?? "");
  useLayoutEffect(() => {
    if (active) window.scrollTo({ top: 0, behavior: "instant" });
  }, [active, slot]);
  return (
    <DetailFlowContext.Provider value={active}>
      {!staticAction && (
        <Activity mode={active ? "hidden" : "visible"}>
          <PreserveListScroll>{children}</PreserveListScroll>
        </Activity>
      )}
      {detail}
    </DetailFlowContext.Provider>
  );
}

/** Intercepted details return to the exact history entry; direct URLs retain
 * their ordinary, safe list link. */
export function DetailReturnLink(props: ComponentProps<typeof Link>) {
  const active = useContext(DetailFlowContext);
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
  const active = useContext(DetailFlowContext);
  const router = useRouter();
  return () => (active ? router.back() : router.push(fallback));
}
