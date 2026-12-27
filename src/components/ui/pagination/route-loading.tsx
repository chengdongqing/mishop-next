"use client";

import {
  createContext,
  useContext,
  useTransition,
  type PropsWithChildren,
  type TransitionStartFunction,
} from "react";

const RouteLoadingContext = createContext<{
  pending: boolean;
  start: TransitionStartFunction;
} | null>(null);

/** A list owns the pending state of its URL-backed navigation, not the entire route. */
export function RouteLoadingScope({ children }: PropsWithChildren) {
  const [pending, start] = useTransition();
  return (
    <RouteLoadingContext.Provider value={{ pending, start }}>
      {children}
    </RouteLoadingContext.Provider>
  );
}

export function useRouteLoading() {
  return useContext(RouteLoadingContext);
}
