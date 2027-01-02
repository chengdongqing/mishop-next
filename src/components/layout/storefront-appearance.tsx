"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import {
  ArtworkEngineContext,
  ARTWORK_ENGINE_EVENT,
  ARTWORK_ENGINE_STORAGE,
  type ArtworkEngine,
} from "@/contexts/artwork-engine";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";
import {
  grayscaleAt,
  nextAppearanceBoundary,
  parseAppearance,
  type StorefrontAppearance,
} from "@/modules/storefront/appearance-model";

export default function StorefrontAppearanceController({
  initial,
  initialEngine = "canvas",
  children,
}: {
  initial?: StorefrontAppearance;
  initialEngine?: ArtworkEngine;
  children: ReactNode;
}) {
  const [engine, setEngine] = useState(initialEngine);
  const [setting, setSetting] = useState(initial);
  const [offset, setOffset] = useState(0);

  const refresh = useCallback(async () => {
    const response = await fetch("/api/storefront/appearance", { cache: "no-store" });
    if (!response.ok) return;
    const data = await response.json();
    if (data.artworkEngine === "canvas" || data.artworkEngine === "svg")
      setEngine(data.artworkEngine);
    if (!initial) return;
    const next = parseAppearance(data.appearance);
    if (!next || typeof data.serverNow !== "number" || !Number.isFinite(data.serverNow)) return;
    setSetting(next);
    setOffset(data.serverNow - Date.now());
  }, [initial]);
  useRealtimeInvalidation("storefront", refresh, {
    enabled: true,
    fallbackMs: 30000,
    connectedMs: 300000,
  });
  useEffect(() => setEngine(initialEngine), [initialEngine]);
  useEffect(() => {
    const local = (event: Event) => {
      const value = (event as CustomEvent<unknown>).detail;
      if (value === "canvas" || value === "svg") setEngine(value);
    };
    const storage = (event: StorageEvent) => {
      if (event.key === ARTWORK_ENGINE_STORAGE) void refresh().catch(() => {});
    };
    window.addEventListener(ARTWORK_ENGINE_EVENT, local);
    window.addEventListener("storage", storage);
    return () => {
      window.removeEventListener(ARTWORK_ENGINE_EVENT, local);
      window.removeEventListener("storage", storage);
    };
  }, [refresh]);

  useEffect(() => {
    if (!setting) return;
    const current = setting;
    let timer: ReturnType<typeof setTimeout> | undefined;
    function sync() {
      if (timer) clearTimeout(timer);
      const now = Date.now() + offset;
      document.documentElement.toggleAttribute(
        "data-storefront-grayscale",
        grayscaleAt(current, now),
      );
      const next = nextAppearanceBoundary(current, now);
      if (next !== undefined) timer = setTimeout(sync, Math.min(next - now + 10, 2147483647));
    }
    sync();
    document.addEventListener("visibilitychange", sync);
    return () => {
      if (timer) clearTimeout(timer);
      document.removeEventListener("visibilitychange", sync);
    };
  }, [setting, offset]);

  useEffect(() => () => document.documentElement.removeAttribute("data-storefront-grayscale"), []);
  return <ArtworkEngineContext.Provider value={engine}>{children}</ArtworkEngineContext.Provider>;
}
