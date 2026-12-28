import "server-only";
import { z } from "zod";
import { admitted } from "@/modules/mobile-api/admission";
import { consumeRefresh } from "@/modules/mobile-api/refresh";
import { mintMobileAccess } from "@/modules/mobile-api/token";
import { api, ApiError, json, empty } from "./http";
import { sessionCookie, sessionMode, setSessionCookies, deliverSession } from "./session-mode";

const input = z.strictObject({ refreshToken: z.string().regex(/^[A-Za-z0-9_-]{43}$/) });
async function exchange(request: Request, logout: boolean) {
  const mode = sessionMode(request);
  if (!mode || request.headers.has("authorization")) throw new ApiError(400, "invalid_input");
  const scope = logout ? "logout" : "refresh";
  if (!(await admitted(scope + ":all", "all", 600, 60))) throw new ApiError(429, "rate_limited");
  let raw: string | undefined;
  if (mode === "web") {
    await json(request, empty, 1024);
    raw = await sessionCookie(request, "refresh");
  } else raw = (await json(request, input, 1024)).refreshToken;
  if (raw && !(await admitted(scope, raw, 10, 60))) throw new ApiError(429, "rate_limited");
  const result =
    raw && input.shape.refreshToken.safeParse(raw).success
      ? await consumeRefresh(mode, raw, logout)
      : null;
  if (logout) {
    if (mode === "web") await setSessionCookies(request);
    return { ok: true };
  }
  if (!result || result.revoked) {
    if (mode === "web") await setSessionCookies(request);
    throw new ApiError(401, "invalid_refresh");
  }
  const { principal, refreshToken, refreshExpiresAt } = result;
  const access = await mintMobileAccess(principal, mode, refreshExpiresAt);
  return deliverSession(request, mode, { ...access, refreshToken, refreshExpiresAt });
}
export const refreshPost = api((request) => exchange(request, false));
export const refreshLogout = api((request) => exchange(request, true));
