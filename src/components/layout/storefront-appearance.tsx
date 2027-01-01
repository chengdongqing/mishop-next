"use client";

import { useEffect, useState, type ReactNode } from "react";
import { useRealtimeInvalidation } from "@/hooks/use-realtime-invalidation";
import {
  grayscaleAt,
  nextAppearanceBoundary,
  parseAppearance,
  type StorefrontAppearance,
} from "@/modules/storefront/appearance-model";

export default function StorefrontAppearanceController({
  initial,
  children,
}: {
  initial?: StorefrontAppearance;
  children: ReactNode;
}) {
  const [setting, setSetting] = useState(initial);
  const [offset, setOffset] = useState(0);

  useRealtimeInvalidation(
    "storefront",
    async () => {
      if (!initial) return;
      const response = await fetch("/api/storefront/appearance", { cache: "no-store" });
      if (!response.ok) return;
      const data = await response.json();
      const next = parseAppearance(data.appearance);
      if (!next || typeof data.serverNow !== "number" || !Number.isFinite(data.serverNow)) return;
      setSetting(next);
      setOffset(data.serverNow - Date.now());
    },
    { enabled: !!initial, fallbackMs: 30000, connectedMs: 300000 },
  );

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
  return children;
}
