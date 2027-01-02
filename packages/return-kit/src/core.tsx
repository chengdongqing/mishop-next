"use client";
import {
  Activity,
  createContext,
  useContext,
  useLayoutEffect,
  useRef,
  type RefObject,
  type ReactNode,
} from "react";

const DetailFlowContext = createContext<boolean | null>(null);
export const useListDetailScope = () => useContext(DetailFlowContext) !== null;
export const useRetainedDetail = () => useContext(DetailFlowContext) === true;

type Container = string | RefObject<HTMLElement | null>;
type ScrollTarget = Window | HTMLElement;
type ScrollPosition = { left: number; top: number };

function readScroll(target: ScrollTarget): ScrollPosition {
  return "scrollX" in target
    ? { left: target.scrollX, top: target.scrollY }
    : { left: target.scrollLeft, top: target.scrollTop };
}

function scrollTo(target: ScrollTarget, position: ScrollPosition) {
  target.scrollTo({ ...position, behavior: "instant" });
}

function useListScroll(
  active: boolean,
  staticAction: boolean,
  pathname: string,
  container?: Container,
) {
  const position = useRef<ScrollPosition | null>(null);
  const returning = useRef(false);

  useLayoutEffect(() => {
    if (staticAction) {
      position.current = null;
      returning.current = false;
      return;
    }
    const target =
      (typeof container === "string"
        ? document.querySelector<HTMLElement>(container)
        : container?.current) ?? window;
    if (active) {
      returning.current = true;
      scrollTo(target, { left: 0, top: 0 });
      return;
    }

    // Capture while the list is visible. Reading scrollY from Activity's
    // cleanup is too late: display:none can already have shortened the page.
    const saved = returning.current ? position.current : null;
    returning.current = false;
    let frame: number | undefined;
    if (saved) {
      scrollTo(target, saved);
      // Native history restoration and newly reconnected Activity effects may
      // also scroll this frame. The original list position takes precedence.
      frame = requestAnimationFrame(() => scrollTo(target, saved));
    } else {
      position.current = readScroll(target);
    }
    const remember = () => {
      position.current = readScroll(target);
    };
    target.addEventListener("scroll", remember, { passive: true });
    document.addEventListener("click", remember, true);
    return () => {
      target.removeEventListener("scroll", remember);
      document.removeEventListener("click", remember, true);
      if (frame !== undefined) cancelAnimationFrame(frame);
    };
  }, [active, staticAction, pathname, container]);
}

export type FlowProps = {
  children: ReactNode;
  detail: ReactNode;
  staticActions?: readonly string[];
  matchDetail?: "numeric" | "uuid" | "slug" | ((segment: string, pathname: string) => boolean);
  scrollContainer?: Container;
};

const patterns = {
  numeric: /^\d+$/,
  uuid: /^[a-f\d]{8}-(?:[a-f\d]{4}-){3}[a-f\d]{12}$/i,
  slug: /^[a-z0-9]+(?:[-_][a-z0-9]+)*$/i,
};

export function ActivityFlow({
  children,
  detail,
  pathname,
  intercepted,
  staticActions = [],
  matchDetail = "numeric",
  scrollContainer,
}: FlowProps & { pathname: string; intercepted: boolean }) {
  const segment = pathname.split("/").at(-1) ?? "";
  const staticAction = intercepted && staticActions.includes(segment);
  const active =
    intercepted &&
    !staticAction &&
    (typeof matchDetail === "function"
      ? matchDetail(segment, pathname)
      : patterns[matchDetail].test(segment));
  useListScroll(active, staticAction, pathname, scrollContainer);
  return (
    <DetailFlowContext.Provider value={active}>
      {!staticAction && <Activity mode={active ? "hidden" : "visible"}>{children}</Activity>}
      {(active || staticAction) && detail}
    </DetailFlowContext.Provider>
  );
}

export function useReturnNavigation(
  router: { back(): void; push(path: string): void },
  fallback: string,
) {
  const retained = useRetainedDetail();
  return () => (retained ? router.back() : router.push(fallback));
}
