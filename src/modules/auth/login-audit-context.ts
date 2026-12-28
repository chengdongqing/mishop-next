import { diagnosticContext } from "@/modules/diagnostics/request-context";
import { AsyncLocalStorage } from "node:async_hooks";
import { isIP } from "node:net";
import { classifyDevice } from "./device-info";

export const loginTimezoneCookie = "mishop_login_timezone";
export function normalizeLoginTimezone(value: unknown): string | null {
  if (typeof value !== "string" || !value || value.length > 80) return null;
  try {
    return new Intl.DateTimeFormat("en", { timeZone: value }).resolvedOptions().timeZone;
  } catch {
    return null;
  }
}
export function loginMetadata(request: Request, timezone: unknown) {
  const candidates = [
    request.headers.get("x-real-ip")?.trim(),
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim(),
  ];
  const sourceIp = candidates.find((candidate) => candidate && isIP(candidate)) || null;
  const device = classifyDevice(request.headers.get("user-agent"));
  const zone = normalizeLoginTimezone(timezone);
  const diagnostic = diagnosticContext.getStore();
  if (diagnostic && !diagnostic.finished && zone) diagnostic.clientTimezone = zone;
  return {
    sourceIp,
    // Forwarded headers are not an authenticated network identity or location.
    ipSource: sourceIp ? "unverified_proxy" : null,
    timezone: zone,
    userAgent:
      device.browserFamily === "Unknown" && device.osFamily === "Unknown"
        ? null
        : [device.browserFamily, device.osFamily].filter((v) => v !== "Unknown").join(" · "),
  };
}
export type LoginAuditMetadata = ReturnType<typeof loginMetadata>;
export const loginAuditContext = new AsyncLocalStorage<LoginAuditMetadata>();
export function loginAuditMethod(provider: string) {
  if (provider === "email-code") return "email";
  if (provider === "qr-mobile") return "qr-mobile";
  if (["password", "github", "google", "wechat", "alipay"].includes(provider))
    return provider as "password" | "github" | "google" | "wechat" | "alipay";
  return null;
}
