import "server-only";
import { cookies } from "next/headers";
import { ApiError } from "@/modules/mobile-api/errors";
import type { SessionMode } from "@/modules/mobile-api/refresh";

function transport(request: Request) {
  const configured = URL.parse(process.env.AUTH_URL ?? "");
  if (!configured) throw new ApiError(503, "secure_origin_required");
  const local =
    process.env.NODE_ENV === "development" &&
    process.env.MISHOP_MOBILE_DEV_HTTP === "1" &&
    ["localhost", "127.0.0.1", "[::1]"].includes(configured.hostname) &&
    configured.origin === new URL(request.url).origin;
  if ((configured.protocol !== "https:" || new URL(request.url).protocol !== "https:") && !local)
    throw new ApiError(503, "secure_origin_required");
  return configured;
}

export function sessionMode(request: Request): SessionMode | undefined {
  const mode = request.headers.get("x-mishop-session");
  if (mode === null) return undefined;
  if (mode !== "web" && mode !== "native") throw new ApiError(400, "invalid_input");
  const url = transport(request);
  const origin = request.headers.get("origin"),
    site = request.headers.get("sec-fetch-site");
  if (mode === "native") {
    if (origin || site) throw new ApiError(403, "origin_not_allowed");
  } else {
    if (request.headers.has("authorization")) throw new ApiError(400, "invalid_input");
    if (
      (site && site !== "same-origin") ||
      (origin ? origin !== url.origin : request.method !== "GET" || site !== "same-origin")
    )
      throw new ApiError(403, "origin_not_allowed");
  }
  return mode;
}

function names(request: Request) {
  const secure = transport(request).protocol === "https:";
  const prefix = secure ? "__Host-mishop-" : "mishop-dev-";
  return { secure, access: prefix + "access", refresh: prefix + "refresh" };
}
export async function sessionCookie(request: Request, key: "access" | "refresh") {
  return (await cookies()).get(names(request)[key])?.value;
}
interface Credentials {
  accessToken: string;
  expiresAt: string;
  refreshToken: string;
  refreshExpiresAt: string;
}
export async function setSessionCookies(request: Request, value?: Credentials) {
  const jar = await cookies(),
    { access, refresh, secure } = names(request);
  const options = { httpOnly: true, secure, sameSite: "strict" as const, path: "/" };
  jar.set(access, value?.accessToken ?? "", {
    ...options,
    expires: new Date(value?.expiresAt ?? 0),
  });
  jar.set(refresh, value?.refreshToken ?? "", {
    ...options,
    expires: new Date(value?.refreshExpiresAt ?? 0),
  });
}
export async function deliverSession(request: Request, mode: SessionMode, value: Credentials) {
  if (mode === "native") return value;
  await setSessionCookies(request, value);
  return { expiresAt: value.expiresAt, refreshExpiresAt: value.refreshExpiresAt };
}
