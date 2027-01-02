"use client";

import { useEffect, useRef } from "react";
import { io, type Socket } from "socket.io-client";
import type { RealtimeTopic } from "@/infrastructure/realtime";

type Listener = (event: RealtimeTopic | "connect" | "disconnect") => void;
const listeners = new Set<Listener>();
let socket: Socket | undefined;
let reconnect: ReturnType<typeof setTimeout> | undefined;
let failures = 0;
function notify(event: Parameters<Listener>[0]) {
  for (const listener of listeners) listener(event);
}

function connect() {
  if (socket) return;
  const current = io({
    path: "/socket.io",
    addTrailingSlash: false,
    transports: ["websocket"],
    autoConnect: false,
    // All reconnects must pass the availability check first.
    reconnection: false,
    timeout: 5000,
    auth: async (done) => {
      try {
        const response = await fetch("/api/realtime/ticket", {
          method: "POST",
          credentials: "same-origin",
          cache: "no-store",
          signal: AbortSignal.timeout(5000),
        });
        const data = response.ok ? await response.json() : {};
        done({ ticket: typeof data.ticket === "string" ? data.ticket : "" });
      } catch {
        done({ ticket: "" });
      }
    },
  });
  socket = current;
  function retry() {
    if (socket !== current || !listeners.size || reconnect || current.connected) return;
    const delay = Math.min(30_000, 1000 * 2 ** Math.min(failures++, 5));
    reconnect = setTimeout(() => {
      reconnect = undefined;
      void attempt();
    }, delay);
  }
  async function attempt() {
    if (socket !== current || !listeners.size || current.connected) return;
    let available = false;
    try {
      const response = await fetch("/api/realtime/status", {
        cache: "no-store",
        signal: AbortSignal.timeout(5000),
      });
      available = response.ok && (await response.json()).available === true;
    } catch {
      // Ordinary HTTP refreshes continue while the realtime service is offline.
    }
    if (socket !== current || !listeners.size) return;
    if (available) current.connect();
    else retry();
  }
  current.on("connect", () => {
    failures = 0;
    notify("connect");
  });
  current.on("disconnect", () => {
    notify("disconnect");
    retry(); // e.g. server-issued authorization lease expiry
  });
  current.on("connect_error", retry);
  current.on("invalidate", (topic: unknown) => {
    if (topic === "storefront" || topic === "overview" || topic === "payment") notify(topic);
  });
  void attempt();
}
function subscribe(listener: Listener) {
  listeners.add(listener);
  connect();
  return () => {
    listeners.delete(listener);
    if (listeners.size) return;
    if (reconnect) clearTimeout(reconnect);
    reconnect = undefined;
    failures = 0;
    const current = socket;
    socket = undefined;
    current?.removeAllListeners();
    current?.disconnect();
  };
}

type Options = {
  enabled?: boolean;
  fallbackMs?: number;
  connectedMs?: number;
  debounceMs?: number;
  initial?: boolean;
  refreshKey?: string | number;
};

/** Shared connection carries only invalidations. Each consumer reads its existing
 * authoritative data source, coalesces notifications, and polls while disconnected.
 * Connected safety polling recovers Redis/network message loss, no background-tab polling. */
export function useRealtimeInvalidation(
  topic: RealtimeTopic,
  refresh: () => void | Promise<unknown>,
  {
    enabled = true,
    fallbackMs = 15_000,
    connectedMs = 60_000,
    debounceMs = 250,
    initial = true,
    refreshKey,
  }: Options = {},
) {
  const refreshRef = useRef(refresh);
  useEffect(() => {
    refreshRef.current = refresh;
  }, [refresh]);
  useEffect(() => {
    if (!enabled) return;
    let disposed = false,
      inFlight = false,
      dirty = false;
    let firstConnect = !socket?.connected;
    let lastStart = -Infinity;
    let pending: ReturnType<typeof setTimeout> | undefined;
    let polling: ReturnType<typeof setTimeout> | undefined;
    function run() {
      pending = undefined;
      if (disposed || document.visibilityState !== "visible") return;
      if (inFlight) {
        dirty = true;
        return;
      }
      dirty = false;
      inFlight = true;
      lastStart = Date.now();
      void Promise.resolve()
        .then(() => !disposed && refreshRef.current())
        .catch(() => undefined)
        .finally(() => {
          inFlight = false;
          if (dirty && !disposed) requestRefresh();
        });
    }
    function requestRefresh(delay = debounceMs) {
      dirty = true;
      if (disposed || pending || inFlight || document.visibilityState !== "visible") return;
      pending = setTimeout(run, Math.max(delay, 250 - (Date.now() - lastStart)));
    }
    function schedulePoll() {
      if (polling) clearTimeout(polling);
      polling = setTimeout(
        () => {
          requestRefresh(0);
          schedulePoll();
        },
        socket?.connected ? connectedMs : fallbackMs,
      );
    }
    const stop = subscribe((event) => {
      if (event === "connect" || event === "disconnect") schedulePoll();
      if (event === "connect") {
        if (firstConnect) firstConnect = false;
        else requestRefresh();
      } else if (event === topic) requestRefresh();
    });
    function visible() {
      if (document.visibilityState === "visible") requestRefresh(0);
    }
    if (initial) run();
    schedulePoll();
    window.addEventListener("focus", visible);
    document.addEventListener("visibilitychange", visible);
    return () => {
      disposed = true;
      if (pending) clearTimeout(pending);
      if (polling) clearTimeout(polling);
      window.removeEventListener("focus", visible);
      document.removeEventListener("visibilitychange", visible);
      stop();
    };
  }, [topic, enabled, fallbackMs, connectedMs, debounceMs, initial, refreshKey]);
}
