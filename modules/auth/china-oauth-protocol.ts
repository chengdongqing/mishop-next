import { createHash, sign } from "node:crypto";
import { customFetch } from "next-auth";
import type { OAuthConfig } from "next-auth/providers";
import { alipayCanonical, verifyAlipayResponse } from "@/modules/payments/alipay";
import { shanghaiTimestamp } from "@/modules/payments/protocol";
import {
  chinaCallback,
  type AlipayLoginConfig,
  type WechatLoginConfig,
} from "./china-oauth-config";

export const WECHAT_AUTHORIZE = "https://open.weixin.qq.com/connect/qrconnect";
export const WECHAT_TOKEN = "https://api.weixin.qq.com/sns/oauth2/access_token";
export const ALIPAY_AUTHORIZE = "https://openauth.alipay.com/oauth2/publicAppAuthorize.htm";
export const ALIPAY_TOKEN = "https://openapi.alipay.com/gateway.do";
const ALIPAY_METHOD = "alipay.system.oauth.token";
type ChinaConfig = WechatLoginConfig | AlipayLoginConfig;
type Fetch = typeof fetch;
function bounded(value: unknown, max = 512): value is string {
  return (
    typeof value === "string" &&
    value.length > 0 &&
    value.length <= max &&
    /^[A-Za-z0-9._~-]+$/.test(value)
  );
}
function record(value: unknown): Record<string, unknown> {
  if (!value || typeof value !== "object" || Array.isArray(value))
    throw new Error("Invalid OAuth response");
  return value as Record<string, unknown>;
}
export function chinaIdentity(config: ChinaConfig, subjectType: string, subject: string) {
  return createHash("sha256")
    .update(JSON.stringify([config.provider, config.appId, subjectType, subject]))
    .digest("hex");
}
export function validChinaIdentity(value: unknown): string | null {
  return typeof value === "string" && /^[a-f0-9]{64}$/.test(value) ? value : null;
}
export type ProviderToken = {
  access_token: string;
  token_type: "bearer";
  provider_identity: string;
};
export async function exchangeWechat(
  config: WechatLoginConfig,
  code: string,
  transport: Fetch = fetch,
): Promise<ProviderToken> {
  if (!bounded(code)) throw new Error("Invalid OAuth code");
  const url = new URL(WECHAT_TOKEN);
  url.search = new URLSearchParams({
    appid: config.appId,
    secret: config.secret,
    code,
    grant_type: "authorization_code",
  }).toString();
  const response = await transport(url, {
    method: "GET",
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("OAuth provider rejected");
  const body = record(await response.json());
  if (
    (body.errcode !== undefined && body.errcode !== 0) ||
    !bounded(body.access_token, 4096) ||
    !bounded(body.openid, 128)
  )
    throw new Error("Invalid OAuth token response");
  if (typeof body.scope !== "string" || !body.scope.split(",").includes("snsapi_login"))
    throw new Error("OAuth scope missing");
  return {
    access_token: body.access_token,
    token_type: "bearer",
    provider_identity: chinaIdentity(config, "openid", body.openid),
  };
}
export function alipayTokenParams(config: AlipayLoginConfig, code: string, now = new Date()) {
  if (!bounded(code)) throw new Error("Invalid OAuth code");
  const params = {
    app_id: config.appId,
    method: ALIPAY_METHOD,
    format: "JSON",
    charset: "utf-8",
    sign_type: "RSA2",
    timestamp: shanghaiTimestamp(now),
    version: "1.0",
    grant_type: "authorization_code",
    code,
  };
  return {
    ...params,
    sign: sign("RSA-SHA256", Buffer.from(alipayCanonical(params)), config.signingKey).toString(
      "base64",
    ),
  };
}
export async function exchangeAlipay(
  config: AlipayLoginConfig,
  code: string,
  transport: Fetch = fetch,
): Promise<ProviderToken> {
  const params = alipayTokenParams(config, code);
  const response = await transport(ALIPAY_TOKEN, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded;charset=utf-8",
      Accept: "application/json",
    },
    body: new URLSearchParams(params),
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (!response.ok) throw new Error("OAuth provider rejected");
  // Exact-byte response RSA2 verification shared with the gateway protocol,
  // using a dedicated login public key, not the payment runtime config.
  const body = verifyAlipayResponse(
    { platformKey: config.platformKey },
    ALIPAY_METHOD,
    await response.text(),
  );
  if ((body.code !== undefined && body.code !== "10000") || !bounded(body.access_token, 4096))
    throw new Error("Invalid OAuth token response");
  if (body.app_id !== undefined && body.app_id !== config.appId)
    throw new Error("OAuth app mismatch");
  const kind = bounded(body.open_id, 128) ? "open_id" : "user_id";
  const subject = body[kind];
  if (!bounded(subject, 128)) throw new Error("OAuth identity missing");
  return {
    access_token: body.access_token,
    token_type: "bearer",
    provider_identity: chinaIdentity(config, kind, subject),
  };
}
export function chinaProvider(config: ChinaConfig, transport?: Fetch): OAuthConfig<{ id: string }> {
  const wechat = config.provider === "wechat";
  const endpoint = wechat ? WECHAT_TOKEN : ALIPAY_TOKEN;
  return {
    id: config.provider,
    name: wechat ? "WeChat" : "Alipay",
    type: "oauth",
    clientId: config.appId,
    client: { token_endpoint_auth_method: "none" },
    checks: ["state"],
    authorization: {
      url: wechat ? WECHAT_AUTHORIZE : ALIPAY_AUTHORIZE,
      params: wechat
        ? { appid: config.appId, scope: "snsapi_login" }
        : { app_id: config.appId, scope: "auth_user" },
    },
    token: endpoint,
    // The trusted token response contains the app-scoped identity. No additional
    // profile permissions or arbitrary userinfo network request is necessary.
    userinfo: {
      url: endpoint,
      async request({ tokens }: { tokens: Record<string, unknown> }) {
        const id = validChinaIdentity(tokens.provider_identity);
        if (!id) throw new Error("OAuth identity missing");
        return { id };
      },
    },
    profile(profile) {
      const id = validChinaIdentity(profile.id);
      if (!id) throw new Error("OAuth identity missing");
      return { id, name: null, email: null, image: null };
    },
    [customFetch]: async (input, init) => {
      try {
        const url = input instanceof Request ? input.url : input.toString();
        if (url !== endpoint || init?.method !== "POST" || !(init.body instanceof URLSearchParams))
          throw new Error("Invalid OAuth endpoint");
        const body = init.body;
        const code = body.get("code");
        if (
          !code ||
          body.getAll("code").length !== 1 ||
          body.get("grant_type") !== "authorization_code" ||
          body.get("redirect_uri") !== chinaCallback(config) ||
          body.get("client_id") !== config.appId
        )
          throw new Error("Invalid OAuth grant");
        const token =
          config.provider === "wechat"
            ? await exchangeWechat(config, code, transport)
            : await exchangeAlipay(config, code, transport);
        return Response.json(token);
      } catch {
        // Provider errors may contain credentials or token URLs; do not expose them.
        return Response.json({ error: "invalid_grant" }, { status: 400 });
      }
    },
  };
}
