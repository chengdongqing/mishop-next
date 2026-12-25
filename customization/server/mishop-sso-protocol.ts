import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import { designReturnAllowed } from "../contracts/design-admin-scope.ts";

export const DESIGN_COOKIE = "pod_mishop_design";
export const DESIGN_SCOPE = "pod:design-admin";
export const ASSERTION_TTL_SECONDS = 30;
export const DESIGN_SESSION_TTL_SECONDS = 15 * 60;
const MAX_TOKEN = 4096;
const loopback = new Set(["localhost", "127.0.0.1", "[::1]"]);
export type SsoConfig = { issuer: string; audience: string; secret: string };
export type Assertion = {
  v: 1;
  iss: string;
  aud: string;
  sub: string;
  scope: typeof DESIGN_SCOPE;
  iat: number;
  exp: number;
  jti: string;
  returnTo: string;
};
type Session = Omit<Assertion, "returnTo">;
export function ssoRequested(env: NodeJS.ProcessEnv = process.env) {
  return env.POD_MISHOP_SSO_ENABLED === "true";
}
function localOrigin(input?: string) {
  if (!input) return;
  try {
    const url = new URL(input);
    if (
      url.origin === input &&
      loopback.has(url.hostname) &&
      ["http:", "https:"].includes(url.protocol) &&
      url.port
    )
      return url;
  } catch {}
}
export function ssoConfig(env: NodeJS.ProcessEnv = process.env): SsoConfig | undefined {
  if (!ssoRequested(env) || env.NODE_ENV !== "development" || env.VERCEL) return;
  const host = localOrigin(env.POD_MISHOP_HOST_ORIGIN),
    pod = localOrigin(env.POD_MISHOP_POD_ORIGIN);
  const secret = env.POD_MISHOP_SSO_SECRET;
  if (
    !host ||
    !pod ||
    host.origin === pod.origin ||
    host.hostname !== pod.hostname ||
    host.protocol !== pod.protocol ||
    !secret ||
    Buffer.byteLength(secret, "utf8") < 32 ||
    Buffer.byteLength(secret, "utf8") > 512 ||
    secret.trim() !== secret ||
    !/^[A-Za-z0-9_-]+$/.test(secret) ||
    secret === env.POD_ADMIN_PASSWORD ||
    secret === env.POD_SESSION_SECRET
  )
    return;
  return { issuer: host.origin, audience: pod.origin, secret };
}
export function actualOrigin(request: Request) {
  try {
    const url = new URL(request.url),
      host = request.headers.get("host") || url.host;
    if (!/^(?:localhost|127\.0\.0\.1|\[::1\]):[0-9]{1,5}$/.test(host)) return;
    return new URL(url.protocol + "//" + host).origin;
  } catch {}
}
function mac(payload: string, secret: string, context = "") {
  return createHmac("sha256", secret)
    .update(context + payload)
    .digest("base64url");
}
function equal(a: string, b: string) {
  const left = Buffer.from(a),
    right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}
function toPayload(value: object) {
  return Buffer.from(JSON.stringify(value)).toString("base64url");
}
function open<T>(token: string, config: SsoConfig, context: string) {
  if (!token || token.length > MAX_TOKEN) return;
  const parts = token.split(".");
  if (parts.length !== 2 || !parts.every((p) => /^[a-zA-Z0-9_-]+$/.test(p))) return;
  const [payload, signature] = parts;
  if (!equal(signature, mac(payload, config.secret, context))) return;
  try {
    const raw = Buffer.from(payload, "base64url");
    if (raw.toString("base64url") !== payload) return;
    const parsed = JSON.parse(raw.toString("utf8"));
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return;
    return parsed as T;
  } catch {}
}
function validClaims(
  value: Session | undefined,
  config: SsoConfig,
  now: number,
  ttl: number,
  skew: number,
) {
  return (
    !!value &&
    value.v === 1 &&
    value.iss === config.issuer &&
    value.aud === config.audience &&
    value.scope === DESIGN_SCOPE &&
    typeof value.sub === "string" &&
    /^[a-zA-Z0-9_-]{1,100}$/.test(value.sub) &&
    typeof value.jti === "string" &&
    /^[a-zA-Z0-9_-]{16,128}$/.test(value.jti) &&
    Number.isSafeInteger(value.iat) &&
    Number.isSafeInteger(value.exp) &&
    value.iat <= now + skew &&
    value.exp > now &&
    value.exp > value.iat &&
    value.exp - value.iat <= ttl
  );
}
const assertionKeys = ["v", "iss", "aud", "sub", "scope", "iat", "exp", "jti", "returnTo"]
  .sort()
  .join(",");
const sessionKeys = ["v", "iss", "aud", "sub", "scope", "iat", "exp", "jti"].sort().join(",");
export function verifyAssertion(
  token: string,
  config: SsoConfig,
  now = Math.floor(Date.now() / 1000),
) {
  const value = open<Assertion>(token, config, "");
  if (
    !validClaims(value, config, now, ASSERTION_TTL_SECONDS, 5) ||
    !value ||
    Object.keys(value).sort().join(",") !== assertionKeys ||
    typeof value.returnTo !== "string" ||
    !designReturnAllowed(value.returnTo)
  )
    return;
  return value;
}
export function createDesignSession(
  config: SsoConfig,
  value: Assertion,
  now = Math.floor(Date.now() / 1000),
) {
  const payload = toPayload({
    v: 1,
    iss: config.issuer,
    aud: config.audience,
    sub: value.sub,
    scope: DESIGN_SCOPE,
    iat: now,
    exp: now + DESIGN_SESSION_TTL_SECONDS,
    jti: randomUUID(),
  });
  return payload + "." + mac(payload, config.secret, "pod-design-session:");
}
export function verifyDesignSession(
  token: string,
  config: SsoConfig,
  now = Math.floor(Date.now() / 1000),
) {
  const value = open<Session>(token, config, "pod-design-session:");
  return validClaims(value, config, now, DESIGN_SESSION_TTL_SECONDS, 5) &&
    value &&
    Object.keys(value).sort().join(",") === sessionKeys
    ? value
    : undefined;
}
export function cookieValue(request: Request, name: string) {
  const values = (request.headers.get("cookie") || "")
    .split(";")
    .map((v) => v.trim())
    .filter((v) => v.startsWith(name + "="));
  return values.length === 1 ? values[0].slice(name.length + 1) : undefined;
}
export function designCookiePresent(request: Request) {
  return (request.headers.get("cookie") || "")
    .split(";")
    .some((v) => v.trim().startsWith(DESIGN_COOKIE + "="));
}
export function readDesignSession(request: Request, env: NodeJS.ProcessEnv = process.env) {
  const config = ssoConfig(env),
    token = cookieValue(request, DESIGN_COOKIE);
  if (!config || !token || actualOrigin(request) !== config.audience) return;
  return verifyDesignSession(token, config);
}
export function designCookie(token: string, config: SsoConfig) {
  return (
    DESIGN_COOKIE +
    "=" +
    token +
    "; Path=/; HttpOnly; SameSite=Strict; Max-Age=" +
    DESIGN_SESSION_TTL_SECONDS +
    (config.audience.startsWith("https:") ? "; Secure" : "")
  );
}
export const clearDesignCookie = DESIGN_COOKIE + "=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0";
