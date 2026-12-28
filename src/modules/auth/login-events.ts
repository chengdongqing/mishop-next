import { getDatabase } from "@/infrastructure/database";
import { customerLoginEvents } from "@/lib/schema";
import type { LoginAuditMetadata } from "./login-audit-context";
export { loginMetadata } from "./login-audit-context";

export async function recordSuccessfulLogin(
  userId: number,
  method:
    | "password"
    | "sms"
    | "email"
    | "github"
    | "google"
    | "wechat"
    | "alipay"
    | "qr-mobile"
    | "oauth-handoff",
  metadata?: LoginAuditMetadata,
) {
  try {
    await getDatabase()
      .insert(customerLoginEvents)
      .values({ userId, method, ...metadata });
  } catch {
    console.warn("登录审计写入失败，请检查数据库迁移");
  }
}
