import { createPrivateKey, createPublicKey, type KeyObject } from "node:crypto";
export type ChinaProvider = "wechat" | "alipay";
type Env = Record<string, string | undefined>;
type Base = { provider: ChinaProvider; appId: string; origin: string };
export type WechatLoginConfig = Base & { provider: "wechat"; secret: string };
export type AlipayLoginConfig = Base & {
  provider: "alipay";
  signingKey: KeyObject;
  platformKey: KeyObject;
};
export function isChinaProvider(value: unknown): value is ChinaProvider {
  return value === "wechat" || value === "alipay";
}
export function approvedOrigin(value: string | undefined): string | null {
  try {
    const url = new URL(value || "");
    if (
      url.protocol !== "https:" ||
      url.origin !== value ||
      url.port ||
      url.username ||
      url.password ||
      !url.hostname.includes(".") ||
      /^\d|\.(?:local|localhost|test|internal)$/.test(url.hostname)
    )
      return null;
    return url.origin;
  } catch {
    return null;
  }
}
export function chinaLoginConfig(provider: "wechat", env?: Env): WechatLoginConfig | null;
export function chinaLoginConfig(provider: "alipay", env?: Env): AlipayLoginConfig | null;
export function chinaLoginConfig(
  provider: ChinaProvider,
  env?: Env,
): WechatLoginConfig | AlipayLoginConfig | null;
export function chinaLoginConfig(provider: ChinaProvider, env: Env = process.env) {
  const origin = approvedOrigin(
    env[provider === "wechat" ? "AUTH_WECHAT_ORIGIN" : "AUTH_ALIPAY_ORIGIN"],
  );
  // Provider-approved production HTTPS origin must be the actual Auth.js origin.
  if (!origin || approvedOrigin(env.AUTH_URL) !== origin || !env.AUTH_SECRET?.trim()) return null;
  if (provider === "wechat") {
    const appId = env.AUTH_WECHAT_ID?.trim(),
      secret = env.AUTH_WECHAT_SECRET?.trim();
    return appId && /^wx[0-9a-f]{16}$/i.test(appId) && secret && /^[0-9a-f]{32}$/i.test(secret)
      ? { provider, origin, appId, secret }
      : null;
  }
  const appId = env.AUTH_ALIPAY_ID?.trim();
  if (!appId || !/^\d{16}$/.test(appId)) return null;
  try {
    const signingKey = createPrivateKey(env.AUTH_ALIPAY_PRIVATE_KEY?.replaceAll("\\n", "\n") || "");
    const platformKey = createPublicKey(env.AUTH_ALIPAY_PUBLIC_KEY?.replaceAll("\\n", "\n") || "");
    if (
      [signingKey, platformKey].some(
        (k) => k.asymmetricKeyType !== "rsa" || (k.asymmetricKeyDetails?.modulusLength ?? 0) < 2048,
      )
    )
      return null;
    return { provider, origin, appId, signingKey, platformKey };
  } catch {
    return null;
  }
}
export function chinaCallback(config: Base) {
  return `${config.origin}/api/auth/callback/${config.provider}`;
}
