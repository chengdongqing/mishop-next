"use client";
import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { useUserInfo } from "@/contexts/user-info-context";
import { localePath, isPublicShopPath } from "@/modules/storefront/locale-path";
import { analyticsPage, type BrowserEvent } from "@/modules/analytics/event-schema";

function analyticsShopPath(path: string) {
  const locale = localePath(path);
  const raw = locale ? path.slice(locale.length + 1) || "/" : path;
  return analyticsPage(locale && isPublicShopPath(raw) ? raw : path);
}
function eventKey() {
  if (typeof crypto.randomUUID === "function") return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 15) | 64;
  bytes[8] = (bytes[8] & 63) | 128;
  const h = Array.from(bytes, (b) => b.toString(16).padStart(2, "0")).join("");
  return (
    h.slice(0, 8) +
    "-" +
    h.slice(8, 12) +
    "-" +
    h.slice(12, 16) +
    "-" +
    h.slice(16, 20) +
    "-" +
    h.slice(20)
  );
}
function send(event: BrowserEvent) {
  void fetch("/api/analytics", {
    method: "POST",
    body: JSON.stringify(event),
    headers: { "Content-Type": "application/json" },
    keepalive: true,
  }).catch(() => {});
}
export default function BehaviorTracker() {
  const userId = useUserInfo()?.id,
    pathname = usePathname();
  const searchParams = useSearchParams();
  // Observe the order list filter change without including the filter value in any event.
  const orderView = pathname === "/orders" ? (searchParams.get("status") ?? "all") : "";
  // Local dependency only: a committed keyword result page is a new search.
  // The keyword is never included in analytics payloads. Filter/sort/page changes
  // do not count as new searches.
  const searchQuery =
    analyticsShopPath(pathname) === "/search"
      ? (searchParams.get("q") ?? "").trim().slice(0, 100)
      : "";
  useEffect(() => {
    const page = analyticsShopPath(pathname);
    if (!userId || !page) return;
    let enabled = false,
      viewSent = false,
      disposed = false,
      requestSequence = 0;
    let start: number | null = null;
    async function synchronize() {
      const request = ++requestSequence;
      try {
        const response = await fetch("/api/analytics", { cache: "no-store" });
        const data = await response.json();
        if (disposed || request !== requestSequence) return;
        enabled = response.ok && data.enabled === true;
        if (!enabled) {
          start = null;
          return;
        }
        if (!viewSent) {
          send({ eventKey: eventKey(), eventType: "page_view", page: page! });
          if (page === "/search" && searchQuery)
            send({ eventKey: eventKey(), eventType: "search", page: "/search" });
          viewSent = true;
        }
        if (document.visibilityState === "visible" && start === null) start = performance.now();
      } catch {
        if (!disposed && request === requestSequence) {
          enabled = false;
          start = null;
        }
      }
    }
    function flush() {
      if (start === null) return;
      const durationSeconds = Math.min(120, Math.floor((performance.now() - start) / 1000));
      start = null;
      if (enabled && durationSeconds >= 1)
        send({ eventKey: eventKey(), eventType: "dwell", page: page!, durationSeconds });
    }
    function visibility() {
      if (document.visibilityState === "hidden") flush();
      else void synchronize();
    }
    const interval = setInterval(() => {
      if (enabled && document.visibilityState === "visible") {
        flush();
        start = performance.now();
      }
    }, 15000);
    function click(event: MouseEvent) {
      if (!enabled) return;
      const target = event.target instanceof Element ? event.target.closest("a[href]") : null;
      if (!(target instanceof HTMLAnchorElement)) return;
      const url = new URL(target.href),
        destination = url.origin === location.origin ? analyticsShopPath(url.pathname) : null;
      if (destination?.startsWith("/products/")) {
        // Search result cards are explicitly marked by the keyword result list.
        // A header, nav or recommended product on the same page is an ordinary click.
        // Exactly one event is recorded per actual product-link click.
        const fromSearch =
          page === "/search" && !!searchQuery && target.dataset.keywordSearchResult === "true";
        send({
          eventKey: eventKey(),
          eventType: fromSearch ? "search_result_click" : "product_click",
          page: destination,
        });
      }
    }
    void synchronize();
    document.addEventListener("visibilitychange", visibility);
    document.addEventListener("click", click);
    window.addEventListener("pagehide", flush);
    return () => {
      disposed = true;
      clearInterval(interval);
      flush();
      document.removeEventListener("visibilitychange", visibility);
      document.removeEventListener("click", click);
      window.removeEventListener("pagehide", flush);
    };
  }, [pathname, userId, orderView, searchQuery]);
  return null;
}
