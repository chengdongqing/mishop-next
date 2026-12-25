import { isIP } from "node:net";
import { getDatabase } from "@/infrastructure/database";
import { customerLoginEvents } from "@/lib/schema";

export function loginMetadata(request: Request, timezone: unknown) {
  const proxyIp =
    request.headers.get("x-real-ip")?.trim() ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim();
  let zone: string | null = null;
  if (typeof timezone === "string" && timezone.length <= 80) {
    try {
      zone = new Intl.DateTimeFormat("en", { timeZone: timezone }).resolvedOptions().timeZone;
    } catch {}
  }
  return {
    sourceIp: proxyIp && isIP(proxyIp) ? proxyIp : null,
    ipSource: proxyIp && isIP(proxyIp) ? "unverified_proxy" : null,
    timezone: zone,
    userAgent: request.headers.get("user-agent")?.slice(0, 500) || null,
  };
}
export async function recordSuccessfulLogin(
  userId: number,
  method: "password" | "sms" | "email" | "github" | "google" | "wechat" | "alipay",
  request?: Request,
  timezone?: unknown,
) {
  try {
    await getDatabase()
      .insert(customerLoginEvents)
      .values({ userId, method, ...(request ? loginMetadata(request, timezone) : {}) });
  } catch {
    console.warn("登录审计写入失败，请检查数据库迁移");
  }
}
