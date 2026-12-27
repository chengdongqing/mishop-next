import { logoutState } from "@/modules/auth/logout-state";
import { auth, handlers } from "@/auth";
import { NextRequest } from "next/server";
import { chinaLoginConfig, isChinaProvider } from "@/modules/auth/china-oauth-config";
import { restoreChinaCallback, secureStateCookie } from "@/modules/auth/china-oauth-state";
import {
  linkContext,
  linkCookie,
  linkProvider,
  readLink,
  stateHash,
} from "@/modules/auth/social-link-state";
import { classifyDevice, deviceContext } from "@/modules/auth/device-info";
import {
  loginAuditContext,
  loginMetadata,
  loginTimezoneCookie,
} from "@/modules/auth/login-audit-context";
import { userId } from "@/modules/auth/schemas";
function linkFail() {
  return new Response(null, {
    status: 303,
    headers: { Location: "/account?social=failed", "Cache-Control": "no-store" },
  });
}
function socialRoute(request: NextRequest) {
  const parts = request.nextUrl.pathname.slice("/api/auth".length).split("/").filter(Boolean);
  return parts.length === 2 && parts[0] === "callback" && linkProvider(parts[1]) ? parts[1] : null;
}
async function socialCallback(request: NextRequest) {
  const provider = socialRoute(request);
  if (!provider) return handlers.GET(request);
  const states = request.nextUrl.searchParams.getAll("state");
  const marker = request.cookies.get(linkCookie)?.value;
  if (states.length !== 1 || !states[0] || states[0].length > 4096) return linkFail();
  const hash = stateHash(states[0]);
  try {
    const found = await readLink(hash);
    if (!found) return marker === hash ? linkFail() : handlers.GET(request);
    if (found === "used" || !marker || marker !== hash) return linkFail();
    const { intent, raw } = found;
    const cookie =
      request.cookies.get("__Secure-authjs.state")?.value ??
      request.cookies.get("authjs.state")?.value;
    const session = await auth();
    if (
      !cookie ||
      stateHash(cookie) !== intent.cookieHash ||
      intent.provider !== provider ||
      intent.stateHash !== hash ||
      userId(session?.user?.id) !== intent.userId ||
      session?.sessionVersion !== intent.sessionVersion
    )
      return linkFail();
    const response = await linkContext.run({ intent, raw }, () => handlers.GET(request));
    response.headers.append(
      "Set-Cookie",
      linkCookie + "=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0",
    );
    return response;
  } catch {
    return linkFail();
  }
}
function chinaRoute(request: NextRequest) {
  const parts = request.nextUrl.pathname.slice("/api/auth".length).split("/").filter(Boolean);
  return parts.length === 2 &&
    (parts[0] === "signin" || parts[0] === "callback") &&
    isChinaProvider(parts[1])
    ? { action: parts[0], provider: parts[1] }
    : null;
}
function fail() {
  return new Response(null, {
    status: 303,
    headers: {
      Location: "/auth/signin?error=OAuthCallback",
      "Cache-Control": "no-store",
      "Referrer-Policy": "no-referrer",
    },
  });
}
async function get(request: NextRequest) {
  const route = chinaRoute(request);
  if (!route) return socialRoute(request) ? socialCallback(request) : handlers.GET(request);
  if (route.action !== "callback") return fail();
  const config = chinaLoginConfig(route.provider);
  if (!config) return fail();
  try {
    const normalized = await restoreChinaCallback(
      config,
      new URL(request.url),
      request.cookies.get(secureStateCookie)?.value,
    );
    if (!normalized) return fail();
    return socialCallback(new NextRequest(normalized, { headers: request.headers, method: "GET" }));
  } catch {
    return fail();
  }
}
export async function GET(request: NextRequest) {
  const timezone = request.cookies.get(loginTimezoneCookie)?.value;
  const response = await loginAuditContext.run(loginMetadata(request, timezone), () =>
    deviceContext.run(classifyDevice(request.headers.get("user-agent")), () => get(request)),
  );
  if (socialRoute(request) && timezone)
    response.headers.append(
      "Set-Cookie",
      loginTimezoneCookie + "=; Path=/api/auth; HttpOnly; SameSite=Lax; Max-Age=0",
    );
  return response;
}
export async function POST(request: NextRequest) {
  // PC website login providers use GET callbacks. Initiation must go through
  // the server action that reserves the short state; never accept raw bypasses.
  if (chinaRoute(request) || socialRoute(request)) return fail();
  if (request.nextUrl.pathname.replace(/\/+$/, "") === "/api/auth/signout") {
    const state = { failed: false };
    const response = await logoutState.run(state, () => handlers.POST(request));
    if (state.failed)
      return new Response(
        JSON.stringify({ error: "Session revocation unavailable; retry sign out" }),
        {
          status: 503,
          headers: { "Cache-Control": "no-store", "Content-Type": "application/json" },
        },
      );
    return response;
  }
  return deviceContext.run(classifyDevice(request.headers.get("user-agent")), () =>
    handlers.POST(request),
  );
}
