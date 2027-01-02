import { createRetryWindow, isRealtimeProxyRefused } from "./realtime-failure";
import { randomUUID, createHash } from "node:crypto";
import { channel } from "node:diagnostics_channel";
import { isIP } from "node:net";
import { existsSync } from "node:fs";
import {
  describeError,
  validateErrorDetail,
  type ErrorDetail,
  type ErrorSource,
} from "./error-details";
import { diagnosticContext, type DiagnosticRequest } from "./request-context";
import type { IncomingMessage, ServerResponse } from "node:http";
import {
  safeRoute,
  safeMethod,
  safeError,
  safeStage,
  safeErrorCode,
  type LogEvent,
} from "./contract";
import { getRedis } from "@/infrastructure/redis";
import { databaseUrl } from "@/infrastructure/config";
import { maxEvents, retentionMs } from "./contract";
export function diagnosticsKey(raw = databaseUrl()) {
  const url = new URL(raw);
  const namespace = createHash("sha256")
    .update(
      JSON.stringify([
        url.hostname.toLowerCase(),
        url.port || "3306",
        decodeURIComponent(url.pathname),
      ]),
    )
    .digest("hex")
    .slice(0, 24);
  return "mishop:diagnostics:v1:" + namespace + ":events";
}
const queueLimit = 512;
const batchSize = 128;
type Recorder = {
  queue: LogEvent[];
  active: boolean;
  timer?: ReturnType<typeof setTimeout>;
  installed?: boolean;
  errorsInstalled?: boolean;
  seen?: WeakSet<object>;
  recent?: Map<string, number>;
  errorRate?: { at: number; count: number };
  realtimeRetry?: () => void;
};
const state = globalThis as typeof globalThis & { mishopDiagnostics?: Recorder };
const current = () => (state.mishopDiagnostics ??= { queue: [], active: false });
function schedule() {
  const s = current();
  if (s.timer || s.active) return;
  s.timer = setTimeout(() => {
    s.timer = undefined;
    void flush();
  }, 1000);
  s.timer.unref();
}
async function flush() {
  const s = current();
  if (s.active || !s.queue.length) return;
  s.active = true;
  const batch = s.queue.splice(0, batchSize);
  try {
    const redis = getRedis();
    // A transaction makes per-key age/capacity limits consistent for every writer.
    const transaction = redis.multi();
    const key = diagnosticsKey();
    transaction.zadd(
      key,
      ...(batch.flatMap((event) => [event.at, JSON.stringify(event)]) as [
        number,
        string,
        ...Array<number | string>,
      ]),
    );
    transaction.zremrangebyscore(key, "-inf", Date.now() - retentionMs);
    transaction.zremrangebyrank(key, 0, -(maxEvents + 1));
    transaction.expire(key, Math.ceil(retentionMs / 1000));
    await transaction.exec();
  } catch {
    // Best-effort diagnostic storage must never interrupt an application request.
    // Drop the bounded failed batch; dashboard discloses best-effort capture.
  } finally {
    s.active = false;
    if (s.queue.length) schedule();
  }
}
export function enqueue(event: LogEvent) {
  const s = current();
  if (s.queue.length >= queueLimit) return;
  s.queue.push(event);
  schedule();
}
export function observeHttp(request: IncomingMessage, response: ServerResponse, emit = enqueue) {
  const raw = request.url ?? "";
  const intake = raw.split(/[?#]/, 1)[0] === "/api/diagnostics/client";
  const route = intake ? "/api/diagnostics/client" : safeRoute(raw);
  if (!route) {
    diagnosticContext.enterWith(undefined);
    return;
  }
  const method = safeMethod(request.method);
  const peer = request.socket.remoteAddress;
  const ip = peer && isIP(peer) ? peer.replace(/^::ffff:(?=\d)/, "") : undefined;
  const requestMeta: DiagnosticRequest = {
    requestId: randomUUID(),
    route,
    method,
    ip,
    timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
  };
  diagnosticContext.enterWith(requestMeta);
  const start = performance.now();
  // A document navigation is a single observed HTML request, not a unique visitor.
  const visit =
    method === "GET" &&
    (request.headers["sec-fetch-dest"] === "document" ||
      (!request.headers.rsc &&
        !request.headers["next-router-prefetch"] &&
        String(request.headers.accept ?? "").includes("text/html")));
  response.once("finish", () => {
    const status = response.statusCode;
    requestMeta.finished = true;
    if (intake) return;
    try {
      emit({
        id: randomUUID(),
        at: Date.now(),
        route,
        method,
        ...requestFields(requestMeta),
        kind: visit ? "visit" : "request",
        level: status >= 500 ? "error" : status >= 400 ? "warning" : "info",
        status,
        durationMs: Math.min(86400000, Math.max(0, Math.round(performance.now() - start))),
      });
    } catch {
      /* diagnostics are best effort */
    }
  });
}
export function installRequestCapture() {
  if (current().installed) return;
  current().installed = true;
  channel("http.server.request.start").subscribe((message) => {
    try {
      const { request, response } = message as {
        request: IncomingMessage;
        response: ServerResponse;
      };
      observeHttp(request, response);
    } catch {
      /* ignore unsupported runtime payloads */
    }
  });
}
function requestFields(request?: DiagnosticRequest) {
  if (!request) return {};
  const { requestId, ip, timezone, auth, userId, clientTimezone } = request;
  return { requestId, ip, timezone, auth, userId, clientTimezone };
}
function recordException(
  detail: ErrorDetail,
  source: ErrorSource,
  route: string,
  method: string,
  stage: string,
  matched?: DiagnosticRequest,
  original?: unknown,
  aggregate?: { occurrences: number; firstAt: number; at: number },
) {
  const s = current();
  const now = Date.now();
  if (!s.errorRate || now - s.errorRate.at >= 60_000) s.errorRate = { at: now, count: 0 };
  if (s.errorRate.count >= 120) return;
  if (original && typeof original === "object") {
    const seen = (s.seen ??= new WeakSet());
    if (seen.has(original)) return;
    seen.add(original);
  }
  // Check real source or compiled assets; a fabricated stack must not carry arbitrary strings.
  const clean = (value: ErrorDetail): ErrorDetail => {
    const frames = value.frames.filter((frame) => {
      if (frame.startsWith("node:")) return !source.startsWith("browser-");
      const path = frame.replace(/:\d+:\d+$/, "");
      const root = process.cwd();
      // Diagnostic frames are validated paths, not deployment dependencies.
      // Check the files present at runtime without tracing the source tree.
      if (path.startsWith("/_next/"))
        return (
          existsSync(/* turbopackIgnore: true */ root + "/.next/" + path.slice(7)) ||
          existsSync(/* turbopackIgnore: true */ root + "/.next/dev/" + path.slice(7))
        );
      return existsSync(/* turbopackIgnore: true */ root + "/" + path);
    });
    return {
      ...value,
      frames,
      truncated: value.truncated || frames.length !== value.frames.length,
      ...(value.cause ? { cause: clean(value.cause) } : {}),
    };
  };
  detail = clean(detail);
  const frame = detail.frames.find((f) => f.startsWith("src/"));
  const fingerprint = createHash("sha256")
    .update(
      JSON.stringify([
        route,
        detail.error,
        detail.errorCode,
        detail.message,
        detail.frames.slice(0, 3),
      ]),
    )
    .digest("hex")
    .slice(0, 16);
  const key = (matched?.requestId ?? route) + ":" + fingerprint;
  const recent = (s.recent ??= new Map());
  if (!aggregate && (recent.get(key) ?? 0) > now - 2500) return;
  recent.set(key, now);
  if (recent.size > 512) recent.delete(recent.keys().next().value!);
  s.errorRate.count++;
  enqueue({
    id: randomUUID(),
    at: now,
    route,
    method,
    kind: source.startsWith("browser-") ? "browser" : "runtime",
    level: "error",
    error: safeError(
      detail.error === "Unknown" ? undefined : Object.assign(new Error(), { name: detail.error }),
    ),
    stage,
    fingerprint,
    errorCode: safeErrorCode(detail.errorCode),
    frame,
    source,
    detail,
    ...aggregate,
    ...requestFields(matched),
  });
}
export function captureRuntime(
  error: unknown,
  request: { path: string; method: string },
  context: { routeType: string },
) {
  const route = safeRoute(request.path);
  if (!route) return;
  const method = safeMethod(request.method);
  const meta = diagnosticContext.getStore();
  const matched =
    meta && !meta.finished && meta.route === route && meta.method === method ? meta : undefined;
  recordException(
    describeError(error, process.cwd()),
    "next",
    route,
    method,
    safeStage(context.routeType),
    matched,
    error,
  );
}
function captureProcessError(
  error: unknown,
  source: "server-console" | "uncaught" | "rejection-warning",
) {
  const meta = diagnosticContext.getStore();
  if (meta?.route === "/api/diagnostics/client" || current().active) return;
  const matched = meta && !meta.finished ? meta : undefined;
  recordException(
    describeError(error, process.cwd()),
    source,
    matched?.route ?? "/other",
    matched?.method ?? "OTHER",
    "unknown",
    matched,
    error,
  );
}
export function captureBrowserError(
  value: unknown,
  source: ErrorSource,
  route: string,
  clientTimezone?: string,
) {
  const detail = validateErrorDetail(value);
  const safe = safeRoute(route);
  if (!detail || !source.startsWith("browser-") || !safe) return;
  const request = diagnosticContext.getStore();
  const meta =
    request && !request.finished && request.route === "/api/diagnostics/client"
      ? { ...request, clientTimezone }
      : undefined;
  recordException(detail, source, safe, "OTHER", "unknown", meta);
}
/** Monitor fatal exceptions without altering Node's fatal rejection/exception handling. */
export function installErrorCapture() {
  if (current().errorsInstalled) return;
  current().errorsInstalled = true;
  const original = console.error;
  console.error = function (...args: unknown[]) {
    try {
      original.apply(console, args);
    } finally {
      try {
        const error = args.find((arg) => arg instanceof Error);
        if (error && isRealtimeProxyRefused(args[0], error)) {
          const s = current();
          const detail = {
            ...describeError(error, process.cwd()),
            message: "realtime-unavailable" as const,
          };
          s.realtimeRetry ??= createRetryWindow((aggregate) =>
            recordException(
              detail,
              "server-console",
              "/socket.io",
              "OTHER",
              "proxy",
              undefined,
              undefined,
              aggregate,
            ),
          );
          s.realtimeRetry();
        } else if (error) captureProcessError(error, "server-console");
        else if (typeof args[0] === "string") {
          const projected = Object.assign(new Error(args[0].slice(0, 512)), {
            name: "ConsoleError",
          });
          captureProcessError(projected, "server-console");
        }
      } catch {
        /* preserve console behavior */
      }
    }
  };
  process.on("uncaughtExceptionMonitor", (error) => {
    try {
      captureProcessError(error, "uncaught");
    } catch {
      /* do not interfere */
    }
  });
  process.on("warning", (warning) => {
    if (warning.name === "UnhandledPromiseRejectionWarning")
      try {
        captureProcessError(warning, "rejection-warning");
      } catch {
        /* do not interfere */
      }
  });
}
