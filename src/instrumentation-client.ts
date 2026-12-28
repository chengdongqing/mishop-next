import { describeError, type ErrorSource } from "@/modules/diagnostics/error-details";
import { safeRoute } from "@/modules/diagnostics/contract";
/** Send a small safe projection; never interfere with native error handling. */
if (typeof window !== "undefined") {
  const global = window as Window & { mishopErrorCapture?: boolean };
  if (!global.mishopErrorCapture) {
    global.mishopErrorCapture = true;
    const recent = new Map<string, number>(),
      seen = new WeakSet<object>();
    let sent = 0;
    function report(value: unknown, source: ErrorSource) {
      try {
        if (sent >= 20) return;
        if (value && typeof value === "object") {
          if (seen.has(value)) return;
          seen.add(value);
        }
        const route = safeRoute(location.pathname);
        if (!route) return;
        const detail = describeError(value);
        const key = JSON.stringify([
          route,
          detail.error,
          detail.message,
          detail.frames.slice(0, 2),
        ]);
        const now = Date.now();
        if ((recent.get(key) ?? 0) > now - 10_000) return;
        recent.set(key, now);
        sent++;
        const body = JSON.stringify({
          route,
          source,
          detail,
          timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
        });
        if (body.length > 12_000) return;
        void fetch("/api/diagnostics/client", {
          method: "POST",
          credentials: "same-origin",
          headers: { "Content-Type": "application/json" },
          body,
          keepalive: true,
        }).catch(() => {});
      } catch {
        /* diagnostic capture is always best effort */
      }
    }
    window.addEventListener("error", (event) => {
      if (event.error || event.message) report(event.error ?? event.message, "browser-error");
    });
    window.addEventListener("unhandledrejection", (event) =>
      report(event.reason, "browser-rejection"),
    );
    const original = console.error;
    console.error = function (...args: unknown[]) {
      try {
        original.apply(console, args);
      } finally {
        const error = args.find((arg) => arg instanceof Error);
        if (error) report(error, "browser-console");
        else if (typeof args[0] === "string")
          report(
            Object.assign(new Error(args[0].slice(0, 512)), { name: "ConsoleError" }),
            "browser-console",
          );
      }
    };
  }
}
