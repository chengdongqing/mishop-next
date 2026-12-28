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
export const useRetainedDetail = () => useContext(DetailFlowContext) === true;

type ScrollPosition = { left: number; top: number };

function readScroll(): ScrollPosition {
  return { left: window.scrollX, top: window.scrollY };
}

function scrollTo(position: ScrollPosition) {
  window.scrollTo({ ...position, behavior: "instant" });
}

function useListScroll(active: boolean, staticAction: boolean, pathname: string) {
  const position = useRef<ScrollPosition | null>(null);
  const returning = useRef(false);

  useLayoutEffect(() => {
    if (staticAction) {
      position.current = null;
      returning.current = false;
      return;
    }
    if (active) {
      returning.current = true;
      scrollTo({ left: 0, top: 0 });
      return;
    }

    // Capture while the list is visible. Reading scrollY from Activity's
    // cleanup is too late: display:none can already have shortened the page.
    const saved = returning.current ? position.current : null;
    returning.current = false;
    let frame: number | undefined;
    if (saved) {
      scrollTo(saved);
      // Native history restoration and newly reconnected Activity effects may
      // also scroll this frame. The original list position takes precedence.
      frame = requestAnimationFrame(() => scrollTo(saved));
    } else {
      position.current = readScroll();
    }
    const remember = () => {
      position.current = readScroll();
    };
    window.addEventListener("scroll", remember, { passive: true });
    document.addEventListener("click", remember, true);
    return () => {
      window.removeEventListener("scroll", remember);
      document.removeEventListener("click", remember, true);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [active, staticAction, pathname]);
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
  const pathname = usePathname();
  const lastSegment = pathname.split("/").at(-1) ?? "";
  const active = !!slot && /^\d+$/.test(lastSegment);
  const staticAction = !!slot && staticActions.includes(lastSegment);
  useListScroll(active, staticAction, pathname);
  return (
    <DetailFlowContext.Provider value={active}>
      {!staticAction && <Activity mode={active ? "hidden" : "visible"}>{children}</Activity>}
      {(active || staticAction) && detail}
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
