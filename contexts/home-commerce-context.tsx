"use client";
import { createContext, use, useEffect, useState, type PropsWithChildren } from "react";
import { readLiveCommerce } from "@/services/live-catalog-commerce";
import { subscribeVisibleRefresh } from "./visible-refresh";
type Live = Awaited<ReturnType<typeof readLiveCommerce>>[number];
type State = { status: "pending" | "ready" | "failed"; rows: Map<number, Live> };
const Context = createContext<State | null>(null);
const initial: State = { status: "pending", rows: new Map() };
export function useHomeCommerce() {
  return use(Context);
}
export function HomeCommerceProvider({ ids, children }: PropsWithChildren<{ ids: number[] }>) {
  // Same ID set can arrive in a freshly allocated array, e.g. a locale refresh.
  // Its public market-data request and state need not start over.
  const key = [...new Set(ids)].sort((a, b) => a - b).join(",");
  const [snapshot, setSnapshot] = useState<{ key: string; state: State }>({ key, state: initial });
  useEffect(() => {
    let disposed = false;
    const refresh = async () => {
      try {
        const rows = key ? await readLiveCommerce(key.split(",").map(Number)) : [];
        if (!disposed)
          setSnapshot({
            key,
            state: { status: "ready", rows: new Map(rows.map((row) => [row.id, row])) },
          });
      } catch {
        if (!disposed) setSnapshot({ key, state: { status: "failed", rows: new Map() } });
      }
    };
    const stop = subscribeVisibleRefresh(refresh);
    return () => {
      disposed = true;
      stop();
    };
  }, [key]);
  return <Context value={snapshot.key === key ? snapshot.state : initial}>{children}</Context>;
}
