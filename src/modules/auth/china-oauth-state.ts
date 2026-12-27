import { createHash, randomBytes } from "node:crypto";
import { getRedis } from "@/infrastructure/redis";
import {
  chinaCallback,
  type ChinaProvider,
  type WechatLoginConfig,
  type AlipayLoginConfig,
} from "./china-oauth-config";
import { WECHAT_AUTHORIZE, ALIPAY_AUTHORIZE } from "./china-oauth-protocol";

type Config = WechatLoginConfig | AlipayLoginConfig;
export const secureStateCookie = "__Secure-authjs.state";
const TTL = 15 * 60;
const stateKey = (provider: ChinaProvider, short: string) =>
  `auth:oauth-state:${provider}:${short}`;
const digest = (value: string) => createHash("sha256").update(value).digest("hex");
const TAKE = `
local raw=redis.call('GET',KEYS[1])
if not raw then return false end
local data=cjson.decode(raw)
if data.cookie~=ARGV[1] or data.callback~=ARGV[2] then return false end
redis.call('DEL',KEYS[1])
return data.state`;
function single(params: URLSearchParams, name: string) {
  const values = params.getAll(name);
  return values.length === 1 && values[0] ? values[0] : null;
}
function codeValid(value: string | null): value is string {
  return !!value && value.length <= 512 && /^[A-Za-z0-9._~-]+$/.test(value);
}
/** Called only after Auth.js creates the state and Secure HttpOnly cookie; use
 * a fresh short provider-facing nonce, leaving framework state untouched. */
export async function reserveChinaState(
  config: Config,
  authorizationUrl: string,
  cookie: string | undefined,
) {
  const url = new URL(authorizationUrl);
  const endpoint = config.provider === "wechat" ? WECHAT_AUTHORIZE : ALIPAY_AUTHORIZE;
  const state = single(url.searchParams, "state");
  const appKey = config.provider === "wechat" ? "appid" : "app_id";
  if (
    !cookie ||
    !state ||
    state.length > 4096 ||
    cookie.length > 8192 ||
    url.origin + url.pathname !== endpoint ||
    single(url.searchParams, "redirect_uri") !== chinaCallback(config) ||
    single(url.searchParams, appKey) !== config.appId
  )
    throw new Error("OAuth state unavailable");
  const nonce = randomBytes(16).toString("hex");
  const stored = JSON.stringify({ state, cookie: digest(cookie), callback: chinaCallback(config) });
  if ((await getRedis().set(stateKey(config.provider, nonce), stored, "EX", TTL, "NX")) !== "OK")
    throw new Error("OAuth state unavailable");
  // Only documented authorization parameters are sent to these providers.
  url.search = "";
  url.searchParams.set(appKey, config.appId);
  url.searchParams.set("redirect_uri", chinaCallback(config));
  url.searchParams.set("scope", config.provider === "wechat" ? "snsapi_login" : "auth_user");
  if (config.provider === "wechat") {
    url.searchParams.set("response_type", "code");
    url.hash = "wechat_redirect";
  }
  url.searchParams.set("state", nonce);
  return url.toString();
}
/** Validate the incoming provider response and atomically consume the nonce
 * bound to the exact original Auth.js cookie. Auth.js subsequently validates
 * the restored signed framework state and performs the grant exchange. */
export async function restoreChinaCallback(
  config: Config,
  callbackUrl: URL,
  cookie: string | undefined,
) {
  if (
    !cookie ||
    cookie.length > 8192 ||
    callbackUrl.origin + callbackUrl.pathname !== chinaCallback(config)
  )
    return null;
  const p = callbackUrl.searchParams;
  const nonce = single(p, "state");
  if (!nonce || !/^[a-f0-9]{32}$/.test(nonce) || p.has("error") || p.has("error_scope"))
    return null;
  const alipay = config.provider === "alipay";
  if (alipay ? p.has("code") : p.has("auth_code")) return null;
  const code = single(p, alipay ? "auth_code" : "code");
  if (!codeValid(code)) return null;
  if (alipay && (single(p, "app_id") !== config.appId || single(p, "scope") !== "auth_user"))
    return null;
  const original = await getRedis().eval(
    TAKE,
    1,
    stateKey(config.provider, nonce),
    digest(cookie),
    chinaCallback(config),
  );
  if (typeof original !== "string" || !original || original.length > 4096) return null;
  const normalized = new URL(chinaCallback(config));
  normalized.searchParams.set("code", code);
  normalized.searchParams.set("state", original);
  return normalized;
}
