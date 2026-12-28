"use client";
import {
  createContext,
  use,
  useCallback,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from "react";
import { readLiveCommerce } from "@/services/live-catalog-commerce";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";

type Live = Awaited<ReturnType<typeof readLiveCommerce>>[number];
type State = { status: "pending" | "ready" | "failed"; rows: Map<number, Live> };
const Context = createContext<State | null>(null);
const initial: State = { status: "pending", rows: new Map() };
const empty: State = { status: "ready", rows: new Map() };

export function useHomeCommerce() {
  return use(Context);
}

export function HomeCommerceProvider({ ids, children }: PropsWithChildren<{ ids: number[] }>) {
  // The same ID set may arrive after a locale/RSC refresh. It must not reset
  // visible prices or start another initial request.
  const key = [...new Set(ids)].sort((a, b) => a - b).join(",");
  const [snapshot, setSnapshot] = useState<{ key: string; state: State }>({ key, state: initial });
  const generation = useRef(0);
  useEffect(
    () => () => {
      generation.current++;
    },
    [key],
  );
  const refresh = useCallback(async () => {
    const current = generation.current;
    try {
      const rows = key ? await readLiveCommerce(key.split(",").map(Number)) : [];
      if (current === generation.current)
        setSnapshot({
          key,
          state: { status: "ready", rows: new Map(rows.map((row) => [row.id, row])) },
        });
    } catch {
      if (current === generation.current)
        setSnapshot({ key, state: { status: "failed", rows: new Map() } });
    }
  }, [key]);
  useRealtimeInvalidation("storefront", refresh, {
    enabled: key.length > 0,
    refreshKey: key,
    debounceMs: 1100,
    fallbackMs: 30000,
    connectedMs: 120000,
  });
  return (
    <Context value={!key ? empty : snapshot.key === key ? snapshot.state : initial}>
      {children}
    </Context>
  );
}
