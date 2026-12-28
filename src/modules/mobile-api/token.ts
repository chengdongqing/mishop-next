import { recordDiagnosticPrincipal } from "@/modules/diagnostics/request-context";
import "server-only";
import { encode, decode } from "next-auth/jwt";
import {
  sessionId,
  validateTrackedSession,
  createTrackedSession,
  revokeSignedSession,
  SESSION_MAX_AGE,
} from "@/modules/auth/device-sessions";
import { authCacheNamespace } from "@/modules/auth/session-cache-namespace";
import { classifyDevice } from "@/modules/auth/device-info";
import { recordSuccessfulLogin } from "@/modules/auth/login-events";
import { loginMetadata } from "@/modules/auth/login-audit-context";
import { userId } from "@/modules/auth/schemas";
import type { SessionMode } from "./refresh";
import type { MobilePrincipal } from "./context";

const salt = "mishop-mobile-api-v1/access";
function secret() {
  const secret = process.env.AUTH_SECRET?.trim();
  if (!secret || secret.length < 32) throw Error("Mobile authentication requires AUTH_SECRET");
  return secret;
}

export async function mintMobileAccess(
  principal: MobilePrincipal,
  mode?: SessionMode,
  absolute?: string,
) {
  const maxAge = mode
    ? Math.min(900, Math.floor(((absolute ? Date.parse(absolute) : Infinity) - Date.now()) / 1000))
    : SESSION_MAX_AGE;
  if (maxAge < 1) throw Error("Session expired");
  const accessToken = await encode({
    secret: secret(),
    salt,
    maxAge,
    token: {
      sub: String(principal.userId),
      sid: principal.sessionId,
      sessionVersion: principal.version,
      aud: authCacheNamespace(),
      type: mode === "web" ? "mishop-web-access" : "mishop-mobile-access",
    },
  });
  return { accessToken, expiresAt: new Date(Date.now() + maxAge * 1000).toISOString() };
}

export async function decodeMobileAccess(
  accessToken: string,
  web = false,
): Promise<MobilePrincipal | null> {
  if (!accessToken || accessToken.length > 4096) return null;
  try {
    const token = await decode({ secret: secret(), salt, token: accessToken });
    const id = userId(token?.sub),
      sid = sessionId(token?.sid),
      version = token?.sessionVersion;
    if (
      !id ||
      !sid ||
      typeof version !== "number" ||
      !Number.isSafeInteger(version) ||
      version < 1 ||
      token?.type !== (web ? "mishop-web-access" : "mishop-mobile-access") ||
      typeof token.exp !== "number" ||
      token.exp <= Date.now() / 1000 ||
      token.aud !== authCacheNamespace()
    )
      return null;
    return { userId: id, version, sessionId: sid };
  } catch {
    return null;
  }
}

export async function verifyMobileRequest(request: Request) {
  const header = request.headers.get("authorization");
  const accessToken = /^Bearer ([A-Za-z0-9_.-]+)$/i.exec(header ?? "")?.[1];
  if (!accessToken) return null;
  return verifyAccess(accessToken, false);
}

export async function verifyAccess(accessToken: string, web: boolean) {
  const identity = await decodeMobileAccess(accessToken, web);
  if (
    !identity ||
    !(await validateTrackedSession(identity.userId, identity.version, identity.sessionId))
  )
    return null;
  recordDiagnosticPrincipal(identity.userId);
  return identity;
}

export async function registerMobileLogin(
  request: Request,
  identity: { id: string; sessionVersion: number },
  method: "password" | "email-code" | "oauth-handoff" | "qr-mobile",
  timezone?: string,
  sourceSessionId?: string,
  mode?: SessionMode,
) {
  // Confirm encryption configuration before creating a persistent session.
  secret();
  const id = userId(identity.id);
  if (!id) return null;
  const sid = await createTrackedSession(
    id,
    identity.sessionVersion,
    method,
    classifyDevice(request.headers.get("user-agent")),
    sourceSessionId,
  );
  if (!sid) return null;
  const principal = { userId: id, version: identity.sessionVersion, sessionId: sid };
  let access: Awaited<ReturnType<typeof mintMobileAccess>>;
  try {
    access = await mintMobileAccess(principal, mode);
  } catch (error) {
    await revokeSignedSession(id, identity.sessionVersion, { sid });
    throw error;
  }
  await recordSuccessfulLogin(
    id,
    method === "email-code" ? "email" : method,
    loginMetadata(request, timezone),
  );
  return { principal, ...access };
}
