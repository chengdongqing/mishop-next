import { REALTIME_PATH, realtimePort } from "@/infrastructure/realtime";
/** Identify only Next's configured local WebSocket transport failure. Never retain its URL. */
export function isRealtimeProxyRefused(message: unknown, error: unknown, port?: number) {
  if (
    typeof message !== "string" ||
    !message.startsWith("Failed to proxy ") ||
    !(error instanceof Error) ||
    (error as NodeJS.ErrnoException).code !== "ECONNREFUSED"
  )
    return false;
  try {
    const url = new URL(message.slice("Failed to proxy ".length));
    return (
      ["http:", "ws:"].includes(url.protocol) &&
      url.hostname === "127.0.0.1" &&
      Number(url.port) === (port ?? realtimePort()) &&
      (url.pathname === REALTIME_PATH || url.pathname === REALTIME_PATH + "/")
    );
  } catch {
    return false;
  }
}
/** Emit the first actual failure immediately, then retain the count of retries in each minute. */
export function createRetryWindow(
  emit: (event: { occurrences: number; firstAt: number; at: number }) => void,
  windowMs = 60_000,
) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let retries = 0,
    firstAt = 0,
    lastAt = 0;
  return () => {
    const now = Date.now();
    if (!timer) {
      emit({ occurrences: 1, firstAt: now, at: now });
      timer = setTimeout(() => {
        timer = undefined;
        if (retries) emit({ occurrences: retries, firstAt, at: lastAt });
        retries = 0;
      }, windowMs);
      timer.unref?.();
      return;
    }
    if (!retries) firstAt = now;
    retries++;
    lastAt = now;
  };
}
