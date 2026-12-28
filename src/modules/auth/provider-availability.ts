import "server-only";
import { chinaLoginConfig } from "@/modules/auth/china-oauth-config";
export async function readOAuthAvailability() {
  return {
    github: Boolean(process.env.AUTH_GITHUB_ID?.trim() && process.env.AUTH_GITHUB_SECRET?.trim()),
    google: Boolean(process.env.AUTH_GOOGLE_ID?.trim() && process.env.AUTH_GOOGLE_SECRET?.trim()),
    wechat: Boolean(chinaLoginConfig("wechat")),
    alipay: Boolean(chinaLoginConfig("alipay")),
  };
}
