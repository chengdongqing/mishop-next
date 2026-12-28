import {
  errorSources,
  allowedCodes,
  validateErrorDetail,
  type ErrorDetail,
  type ErrorSource,
} from "./error-details";
/** Observability records a strict projection, never arbitrary request/error content. */
export const retentionMs = 24 * 60 * 60 * 1000;
export const maxEvents = 4096;
export const logPageSize = 30;
export const kinds = ["visit", "request", "runtime", "browser"] as const;
export const levels = ["info", "warning", "error"] as const;
export type LogKind = (typeof kinds)[number];
export type LogLevel = (typeof levels)[number];
export type LogEvent = {
  id: string;
  at: number;
  kind: LogKind;
  level: LogLevel;
  route: string;
  method: string;
  status?: number;
  durationMs?: number;
  error?: string;
  stage?: string;
  fingerprint?: string;
  requestId?: string;
  ip?: string;
  auth?: "anonymous" | "authenticated";
  userId?: number;
  timezone?: string;
  clientTimezone?: string;
  errorCode?: string;
  frame?: string;
  source?: ErrorSource;
  detail?: ErrorDetail;
  occurrences?: number;
  firstAt?: number;
};
const adminAreas = [
  "products",
  "customization",
  "customers",
  "orders",
  "after-sales",
  "categories",
  "reviews",
  "product-launches",
  "flash-sales",
  "home",
  "legal",
  "videos",
  "system",
] as const;
const customizationAreas = [
  "artworks",
  "customized-products",
  "clipart-categories",
  "font-categories",
  "font-upload",
  "additional-options",
  "additional-products",
  "color-categories",
  "multicolor-categories",
  "map-styles",
] as const;
const systemAreas = ["admins", "roles", "permissions", "settings"] as const;
export function safeErrorCode(value: unknown) {
  return oneOf(value, allowedCodes);
}
export function safeTimezone(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 80) return undefined;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return undefined;
  }
}
export function safeFrame(value: unknown): string | undefined {
  if (typeof value !== "string" || value.length > 200) return undefined;
  return /^src\/(?:app|modules|services|infrastructure|lib)\/[\w./()[\]-]+\.[cm]?[jt]sx?:\d+:\d+$/.test(
    value,
  ) && !value.includes("..")
    ? value
    : undefined;
}
const apiAreas = [
  "addresses",
  "after-sales",
  "auth",
  "cart",
  "categories",
  "checkout",
  "favorites",
  "flash-sale",
  "home",
  "legal",
  "me",
  "orders",
  "product-launches",
  "products",
  "qr-login",
  "regions",
] as const;
const shopAreas = [
  "products",
  "category",
  "flash-sale",
  "search",
  "videos",
  "legal",
  "auth",
  "cart",
  "account",
  "orders",
  "user",
] as const;
const methods = ["GET", "HEAD", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"] as const;
const errorClasses = [
  "Error",
  "TypeError",
  "RangeError",
  "ReferenceError",
  "SyntaxError",
  "AbortError",
  "TimeoutError",
  "AggregateError",
] as const;
const stages = ["render", "route", "action", "proxy"] as const;
function oneOf<T extends string>(value: unknown, list: readonly T[]): T | undefined {
  return typeof value === "string" && (list as readonly string[]).includes(value)
    ? (value as T)
    : undefined;
}
export function safeMethod(method: unknown) {
  return oneOf(method, methods) ?? "OTHER";
}
export function safeError(error: unknown) {
  return error instanceof Error ? (oneOf(error.name, errorClasses) ?? "Error") : "Unknown";
}
export function safeStage(stage: unknown) {
  return oneOf(stage, stages) ?? "unknown";
}
export function safeRoute(raw: string): string | null {
  // No decoded URL, identifier, raw path segment or query is ever retained.
  const path = raw.split(/[?#]/, 1)[0]?.split("/").filter(Boolean) ?? [];
  if (["zh-CN", "zh-TW", "en", "ar"].includes(path[0])) path.shift();
  const [first, second, third] = path;
  if (!first) return "/";
  if (
    first === "_next" ||
    first === "files" ||
    first === "socket.io" ||
    first === "health" ||
    first === "healthz" ||
    first === "readyz" ||
    first === "favicon.ico" ||
    first.startsWith("pod-") ||
    /\.(?:png|jpg|jpeg|svg|css|js|webp|ico|woff2?)$/i.test(first)
  )
    return null;
  if (first === "admin") {
    if (second === "logs") return null;
    const area = oneOf(second, adminAreas);
    const sub =
      area === "customization"
        ? oneOf(third, customizationAreas)
        : area === "system"
          ? oneOf(third, systemAreas)
          : undefined;
    if (sub) return "/admin/" + area + "/" + sub + (path.length > 3 ? "/…" : "");
    return area ? "/admin/" + area + (third ? "/…" : "") : second ? "/admin/other" : "/admin";
  }
  if (first === "api") {
    if (
      second === "diagnostics" ||
      second === "realtime" ||
      second === "health" ||
      second === "healthz" ||
      second === "readyz"
    )
      return null;
    if (second === "v1") {
      const area = oneOf(third, apiAreas);
      return area ? "/api/v1/" + area + (path.length > 3 ? "/…" : "") : "/api/v1/other";
    }
    return second === "auth" ? "/api/auth/…" : "/api/other";
  }
  const area = oneOf(first, shopAreas);
  return area ? "/" + area + (second ? "/…" : "") : "/other";
}
export function parseLogEvent(raw: string): LogEvent | null {
  try {
    const e = JSON.parse(raw);
    if (
      !e ||
      typeof e.id !== "string" ||
      !/^[a-f\d-]{36}$/.test(e.id) ||
      typeof e.at !== "number" ||
      !Number.isSafeInteger(e.at) ||
      !oneOf(e.kind, kinds) ||
      !oneOf(e.level, levels) ||
      typeof e.route !== "string" ||
      (safeRoute(e.route) !== e.route &&
        !(e.route === "/socket.io" && e.kind === "runtime" && e.errorCode === "ECONNREFUSED")) ||
      typeof e.method !== "string" ||
      safeMethod(e.method) !== e.method
    )
      return null;
    const detail = validateErrorDetail(e.detail);
    return {
      id: e.id,
      at: e.at,
      kind: e.kind,
      level: e.level,
      route: e.route,
      method: e.method,
      ...(Number.isInteger(e.status) && e.status >= 100 && e.status <= 599
        ? { status: e.status }
        : {}),
      ...(Number.isInteger(e.durationMs) && e.durationMs >= 0 && e.durationMs <= 86400000
        ? { durationMs: e.durationMs }
        : {}),
      ...(oneOf(e.error, [...errorClasses, "Unknown"]) ? { error: e.error } : {}),
      ...(oneOf(e.stage, [...stages, "unknown"]) ? { stage: e.stage } : {}),
      ...(typeof e.fingerprint === "string" && /^[a-f0-9]{16}$/.test(e.fingerprint)
        ? { fingerprint: e.fingerprint }
        : {}),
      ...(typeof e.requestId === "string" && /^[a-f\d-]{36}$/.test(e.requestId)
        ? { requestId: e.requestId }
        : {}),
      ...(typeof e.ip === "string" && /^[a-fA-F\d:.]{3,45}$/.test(e.ip) ? { ip: e.ip } : {}),
      ...(oneOf(e.auth, ["anonymous", "authenticated"] as const) ? { auth: e.auth } : {}),
      ...(e.auth === "authenticated" && Number.isSafeInteger(e.userId) && e.userId > 0
        ? { userId: e.userId }
        : {}),
      ...(safeTimezone(e.timezone) ? { timezone: safeTimezone(e.timezone) } : {}),
      ...(safeTimezone(e.clientTimezone) ? { clientTimezone: safeTimezone(e.clientTimezone) } : {}),
      ...(safeErrorCode(e.errorCode) ? { errorCode: safeErrorCode(e.errorCode) } : {}),
      ...(safeFrame(e.frame) ? { frame: safeFrame(e.frame) } : {}),
      ...(oneOf(e.source, errorSources) ? { source: e.source } : {}),
      ...(detail ? { detail } : {}),
      ...(Number.isSafeInteger(e.occurrences) && e.occurrences > 0 && e.occurrences <= 1000000
        ? { occurrences: e.occurrences }
        : {}),
      ...(Number.isSafeInteger(e.firstAt) && e.firstAt <= e.at && e.firstAt >= e.at - 60_000
        ? { firstAt: e.firstAt }
        : {}),
    };
  } catch {
    return null;
  }
}
export type LogFilter = {
  hours: 1 | 6 | 24;
  kind: LogKind | "all";
  level: LogLevel | "all";
  status: "all" | "2xx" | "3xx" | "4xx" | "5xx";
  page: number;
};
export function normalizeLogFilter(input: Partial<LogFilter> = {}): LogFilter {
  return {
    hours: input.hours === 1 || input.hours === 6 ? input.hours : 24,
    kind: oneOf(input.kind, kinds) ?? "all",
    level: oneOf(input.level, levels) ?? "all",
    status: oneOf(input.status, ["2xx", "3xx", "4xx", "5xx"] as const) ?? "all",
    page: Number.isSafeInteger(input.page)
      ? Math.min(Math.ceil(maxEvents / logPageSize), Math.max(1, input.page!))
      : 1,
  };
}
export function summarizeLogs(events: LogEvent[], input: Partial<LogFilter>, now: number) {
  const filter = normalizeLogFilter(input);
  const span = filter.hours === 1 ? 5 * 60_000 : 60 * 60_000;
  const start = now - filter.hours * 3600_000;
  const anchor = Math.floor(start / span) * span;
  const buckets = Array.from({ length: Math.floor((now - anchor) / span) + 1 }, (_, i) => ({
    at: anchor + i * span,
    visits: 0,
    failures: 0,
  }));
  const scope = events.filter((e) => e.at >= start && e.at <= now);
  const http = scope.filter((e) => e.kind === "visit" || e.kind === "request");
  const failures = http.filter((e) => (e.status ?? 0) >= 400).length;
  const runtimes = scope
    .filter((e) => e.kind === "runtime" || e.kind === "browser")
    .reduce((n, e) => n + (e.occurrences ?? 1), 0);
  const visits = http.filter((e) => e.kind === "visit").length;
  const durations = http
    .flatMap((e) => (e.durationMs === undefined ? [] : [e.durationMs]))
    .sort((a, b) => a - b);
  for (const e of scope) {
    const bucket = buckets.find((b) => e.at >= b.at && e.at < b.at + span);
    if (bucket) {
      if (e.kind === "visit") bucket.visits++;
      if (e.kind === "runtime" || e.kind === "browser" || (e.status ?? 0) >= 400)
        bucket.failures += e.occurrences ?? 1;
    }
  }
  const matched = scope.filter(
    (e) =>
      (filter.kind === "all" || e.kind === filter.kind) &&
      (filter.level === "all" || e.level === filter.level) &&
      (filter.status === "all" ||
        (e.status && Math.floor(e.status / 100) === Number(filter.status[0]))),
  );
  const total = matched.length,
    page = Math.min(filter.page, Math.max(1, Math.ceil(total / logPageSize)));
  return {
    now,
    page,
    total,
    visits,
    requests: http.length,
    failures,
    runtimes,
    p95: durations.length ? durations[Math.ceil(durations.length * 0.95) - 1] : null,
    buckets,
    events: matched.slice((page - 1) * logPageSize, page * logPageSize),
    capacityReached: events.length >= maxEvents,
  };
}
export type LogSummary = ReturnType<typeof summarizeLogs>;
