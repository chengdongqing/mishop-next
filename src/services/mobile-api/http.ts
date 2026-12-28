import { recordDiagnosticPrincipal } from "@/modules/diagnostics/request-context";
import "server-only";
import { ZodError, z } from "zod";
import { mobilePrincipal, type MobilePrincipal } from "@/modules/mobile-api/context";
import { sessionMode, sessionCookie } from "./session-mode";
import { verifyAccess, verifyMobileRequest } from "@/modules/mobile-api/token";
import { validateTrackedSession, sessionId } from "@/modules/auth/device-sessions";
import { userId } from "@/modules/auth/schemas";

import { ApiError } from "@/modules/mobile-api/errors";
export { ApiError };

type Params = Record<string, string>;
type Context = { params: Promise<Params> };
type Handler = (request: Request, params: Params, principal?: MobilePrincipal) => Promise<unknown>;
type Policy = { auth?: boolean; optionalAuth?: boolean; browserOnly?: boolean };
const noStore = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const localHosts = new Set(["localhost", "127.0.0.1", "[::1]"]);

function exactOrigin(value: string) {
  const url = URL.parse(value);
  return url && ["https:", "http:"].includes(url.protocol) && url.origin === value
    ? url.origin
    : null;
}

export function appOrigin(request: Request) {
  const configured = URL.parse(process.env.AUTH_URL ?? "");
  const origin = configured?.origin ?? new URL(request.url).origin;
  if (
    !origin.startsWith("https://") &&
    process.env.NODE_ENV === "production" &&
    !localHosts.has(new URL(origin).hostname)
  )
    throw new ApiError(503, "secure_origin_required");
  return origin;
}

export function requestOriginAllowed(request: Request, browserOnly = false) {
  const origin = request.headers.get("origin");
  if (!origin) return !browserOnly || request.headers.get("sec-fetch-site") !== "cross-site";
  if (!exactOrigin(origin)) return false;
  const url = new URL(request.url);
  // Configured deployment origin, never a reflected wildcard.
  const configured = URL.parse(process.env.AUTH_URL ?? "")?.origin;
  if (origin === url.origin || (configured && origin === configured)) return true;
  if (browserOnly) return false;
  const webOrigins = (process.env.MISHOP_MOBILE_WEB_ORIGINS ?? "")
    .split(",")
    .map((item) => exactOrigin(item.trim()))
    .filter(Boolean);
  if (webOrigins.includes(origin)) return true;
  return (
    process.env.NODE_ENV === "development" &&
    localHosts.has(new URL(origin).hostname) &&
    localHosts.has(url.hostname)
  );
}

/** Only an actual same-origin browser request may use its Auth.js cookie.
 * A cross-origin mobile web build must authenticate with an explicit bearer.
 * A supplied invalid bearer never falls back to another identity. */
export function browserCookieAllowed(request: Request) {
  const site = request.headers.get("sec-fetch-site");
  if (site && site !== "same-origin") return false;
  const origin = request.headers.get("origin");
  return origin ? requestOriginAllowed(request, true) : site === "same-origin";
}
export async function resolvePrincipal(request: Request) {
  const mode = sessionMode(request);
  if (mode === "web") {
    const access = await sessionCookie(request, "access");
    return access ? verifyAccess(access, true) : null;
  }
  if (mode === "native" && !request.headers.has("authorization")) return null;
  if (request.headers.has("authorization")) return verifyMobileRequest(request);
  if (!browserCookieAllowed(request) || !request.headers.has("cookie")) return null;
  const { auth } = await import("@/auth");
  const session = await auth();
  const id = userId(session?.user?.id),
    sid = sessionId(session?.sessionId),
    version = session?.sessionVersion;
  if (
    !id ||
    !sid ||
    typeof version !== "number" ||
    !(await validateTrackedSession(id, version, sid))
  )
    return null;
  return { userId: id, version, sessionId: sid };
}

export function apiHeaders(request: Request, browserOnly = false) {
  const headers = new Headers(noStore);
  headers.set("Vary", "Origin");
  const origin = request.headers.get("origin");
  if (origin && !browserOnly && requestOriginAllowed(request)) {
    headers.set("Access-Control-Allow-Origin", origin);
    headers.set("Access-Control-Allow-Methods", "GET, POST, PATCH, DELETE, OPTIONS");
    headers.set("Access-Control-Allow-Headers", "Authorization, Content-Type, Idempotency-Key");
    headers.set("Access-Control-Max-Age", "600");
    // Intentionally no Allow-Credentials: cross-origin clients use bearer auth.
  }
  return headers;
}

export function preflight(request: Request) {
  return new Response(null, {
    status: requestOriginAllowed(request) ? 204 : 403,
    headers: apiHeaders(request),
  });
}

export function api(handler: Handler, policy: Policy = {}) {
  return async (request: Request, context?: Context): Promise<Response> => {
    const headers = apiHeaders(request, policy.browserOnly);
    try {
      if (!requestOriginAllowed(request, policy.browserOnly))
        throw new ApiError(403, "origin_not_allowed");
      sessionMode(request);
      const principal =
        policy.auth || policy.optionalAuth ? await resolvePrincipal(request) : undefined;
      if (policy.auth || policy.optionalAuth) recordDiagnosticPrincipal(principal?.userId);
      if (
        (policy.auth || (policy.optionalAuth && request.headers.has("authorization"))) &&
        !principal
      )
        throw new ApiError(401, "authentication_required");
      const params = context ? await context.params : {};
      const call = () => handler(request, params, principal ?? undefined);
      const body = principal ? await mobilePrincipal.run(principal, call) : await call();
      if (body instanceof Response) {
        headers.forEach((value, key) => body.headers.set(key, value));
        return body;
      }
      return Response.json(body, { headers });
    } catch (error) {
      if (error instanceof ApiError)
        return Response.json(
          { error: error.code, ...(error.publicMessage ? { message: error.publicMessage } : {}) },
          { status: error.status, headers },
        );
      if (error instanceof ZodError)
        return Response.json({ error: "invalid_input" }, { status: 400, headers });
      const digest = typeof error === "object" && error && "digest" in error ? error.digest : null;
      if (digest === "NEXT_HTTP_ERROR_FALLBACK;404")
        return Response.json({ error: "not_found" }, { status: 404, headers });
      // Driver and authentication errors may carry private values. Never echo or log them.
      console.warn("Mobile API request failed");
      return Response.json({ error: "service_unavailable" }, { status: 503, headers });
    }
  };
}

export const privateApi = (handler: Handler) => api(handler, { auth: true });

export async function json<T>(
  request: Request,
  schema: z.ZodType<T>,
  limit = 64 * 1024,
): Promise<T> {
  if (!/^application\/json(?:\s*;|$)/i.test(request.headers.get("content-type") ?? ""))
    throw new ApiError(415, "json_required");
  const announced = Number(request.headers.get("content-length") ?? 0);
  if (announced > limit) throw new ApiError(413, "body_too_large");
  const reader = request.body?.getReader();
  const decoder = new TextDecoder("utf-8", { fatal: true });
  let size = 0,
    raw = "";
  try {
    if (reader) {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        size += value.length;
        if (size > limit) {
          await reader.cancel();
          throw new ApiError(413, "body_too_large");
        }
        raw += decoder.decode(value, { stream: true });
      }
    }
    raw += decoder.decode();
    return schema.parse(JSON.parse(raw));
  } catch (error) {
    if (error instanceof ApiError || error instanceof ZodError) throw error;
    throw new ApiError(400, "invalid_json");
  } finally {
    reader?.releaseLock();
  }
}

export const idNumber = z.number().int().positive().max(2147483647);
export const idParam = z
  .string()
  .regex(/^[1-9]\d{0,9}$/)
  .transform(Number)
  .pipe(idNumber);
export const id = (params: Params, key = "id") => idParam.parse(params[key]);
export const pageParam = z
  .string()
  .regex(/^[1-9]\d{0,2}$/)
  .transform(Number)
  .pipe(z.number().max(500))
  .optional();
export function query<T>(request: Request, schema: z.ZodType<T>): T {
  const params = new URL(request.url).searchParams;
  if (params.size !== new Set(params.keys()).size) throw new ApiError(400, "invalid_query");
  const result = schema.safeParse(Object.fromEntries(params));
  if (!result.success) throw new ApiError(400, "invalid_query");
  return result.data;
}
export function page<T>(input: {
  page: number;
  size: number;
  pages: number;
  total: number;
  data: T;
}) {
  const { page, size, pages, total, data } = input;
  return { page, pageSize: size, totalPages: pages, total, items: data };
}
export function result<T>(value: { ok: true; data: T } | { ok: false; error: string }) {
  if (!value.ok) throw new ApiError(409, "business_conflict", value.error);
  return { ok: true, data: value.data };
}
export const empty = z.strictObject({});
export function form(input: Record<string, unknown>) {
  const data = new FormData();
  for (const [key, value] of Object.entries(input)) {
    if (value === null || value === undefined) continue;
    data.set(
      key,
      typeof value === "string"
        ? value
        : typeof value === "boolean"
          ? value
            ? "1"
            : "0"
          : typeof value === "number"
            ? String(value)
            : JSON.stringify(value),
    );
  }
  return data;
}
