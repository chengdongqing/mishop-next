import { expect, it, vi, beforeEach, afterEach } from "vite-plus/test";
import { generateKeyPairSync, randomUUID, sign, verify } from "node:crypto";
import { NextRequest } from "next/server";
import {
  chinaLoginConfig,
  chinaCallback,
  type AlipayLoginConfig,
  type WechatLoginConfig,
} from "./china-oauth-config";
import {
  ALIPAY_AUTHORIZE,
  ALIPAY_TOKEN,
  WECHAT_AUTHORIZE,
  WECHAT_TOKEN,
  chinaIdentity,
  exchangeAlipay,
  exchangeWechat,
} from "./china-oauth-protocol";
import { reserveChinaState, restoreChinaCallback, secureStateCookie } from "./china-oauth-state";
import { alipayCanonical } from "@/infrastructure/alipay-wire";
import { provisionSocialAccount, findSocialAccount } from "./repository";
import { getRedis } from "@/infrastructure/redis";
import { reserveLink, stateHash, linkCookie, type LinkIntent } from "./social-link-state";
import { changeSocialLink } from "./social-link-repository";
const linkMocks = vi.hoisted(() => ({ auth: vi.fn() }));
vi.mock("@/auth", async (original) => ({
  ...(await original<typeof import("@/auth")>()),
  auth: linkMocks.auth,
}));
vi.mock("./social-link-repository", () => ({ changeSocialLink: vi.fn() }));
const appKey = generateKeyPairSync("rsa", { modulusLength: 2048 });
const platformKey = generateKeyPairSync("rsa", { modulusLength: 2048 });
const origin = "https://shop.example.com";
const wx: WechatLoginConfig = {
  provider: "wechat",
  origin,
  appId: "wx0123456789abcdef",
  secret: "0123456789abcdef0123456789abcdef",
};
const ali: AlipayLoginConfig = {
  provider: "alipay",
  origin,
  appId: "1234567890123456",
  signingKey: appKey.privateKey,
  platformKey: platformKey.publicKey,
};
const values = new Map<string, { value: string; expires: number }>();
let now = 0;
const mockRedis = {
  set: vi.fn(async (k: string, v: string, mode: string, ttl: number, nx: string) => {
    if (mode !== "EX" || ttl !== (k.startsWith("auth:social-link:") ? 1200 : 900) || nx !== "NX")
      throw Error("Unexpected state TTL");
    if (values.has(k)) return null;
    values.set(k, { value: v, expires: now + ttl });
    return "OK";
  }),
  get: vi.fn(async (key: string) => {
    const entry = values.get(key);
    return entry && entry.expires > now ? entry.value : null;
  }),
  eval: vi.fn(
    async (script: string, _keys: number, key: string, cookie: string, callback: string) => {
      if (script.includes("'KEEPTTL'")) {
        const entry = values.get(key);
        if (!entry || entry.expires <= now || entry.value !== cookie) return 0;
        values.set(key, { ...entry, value: "used" });
        return 1;
      }
      if (!script.includes("redis.call('DEL',KEYS[1])")) throw Error("State not one-shot");
      const entry = values.get(key);
      if (!entry || entry.expires <= now) return null;
      const data = JSON.parse(entry.value);
      if (data.cookie !== cookie || data.callback !== callback) return null;
      values.delete(key);
      return data.state;
    },
  ),
};
vi.mock("@/infrastructure/redis", () => ({ getRedis: vi.fn() }));
vi.mock("./repository", async (importOriginal) => {
  const actual = await importOriginal<typeof import("./repository")>();
  return {
    ...actual,
    provisionSocialAccount: vi.fn(),
    findSocialAccount: vi.fn(),
    sessionIsCurrent: vi.fn(),
  };
});
vi.mock("./device-sessions", async (original) => ({
  ...(await original<typeof import("./device-sessions")>()),
  createTrackedSession: vi.fn(async () => "a".repeat(64)),
}));
vi.mock("./login-events", () => ({ recordSuccessfulLogin: vi.fn() }));
beforeEach(() => {
  now = 0;
  values.clear();
  vi.clearAllMocks();
  vi.mocked(getRedis).mockReturnValue(mockRedis as unknown as ReturnType<typeof getRedis>);
});
afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});
function env() {
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("AUTH_SECRET", randomUUID());
  vi.stubEnv("AUTH_TRUST_HOST", "true");
  vi.stubEnv("AUTH_WECHAT_ORIGIN", origin);
  vi.stubEnv("AUTH_WECHAT_ID", wx.appId);
  vi.stubEnv("AUTH_WECHAT_SECRET", wx.secret);
  vi.stubEnv("AUTH_ALIPAY_ORIGIN", origin);
  vi.stubEnv("AUTH_ALIPAY_ID", ali.appId);
  vi.stubEnv(
    "AUTH_ALIPAY_PRIVATE_KEY",
    appKey.privateKey.export({ format: "pem", type: "pkcs8" }).toString(),
  );
  vi.stubEnv(
    "AUTH_ALIPAY_PUBLIC_KEY",
    platformKey.publicKey.export({ format: "pem", type: "spki" }).toString(),
  );
}
function aliResponse(value: Record<string, unknown>, valid = true) {
  const raw = JSON.stringify(value);
  const signature = sign(
    "RSA-SHA256",
    Buffer.from(raw),
    valid ? platformKey.privateKey : appKey.privateKey,
  ).toString("base64");
  return new Response(`{"alipay_system_oauth_token_response":${raw},"sign":"${signature}"}`, {
    headers: { "Content-Type": "application/json" },
  });
}
function startUrl(
  config: WechatLoginConfig | AlipayLoginConfig,
  state = "fixture-framework-state",
) {
  return (
    (config.provider === "wechat" ? WECHAT_AUTHORIZE : ALIPAY_AUTHORIZE) +
    "?" +
    new URLSearchParams({
      [config.provider === "wechat" ? "appid" : "app_id"]: config.appId,
      redirect_uri: chinaCallback(config),
      state,
    })
  );
}
function callbackUrl(config: WechatLoginConfig | AlipayLoginConfig, state: string) {
  return new URL(
    chinaCallback(config) +
      "?" +
      new URLSearchParams(
        config.provider === "wechat"
          ? { state, code: "fixture-code" }
          : { state, auth_code: "fixture-code", app_id: config.appId, scope: "auth_user" },
      ),
  );
}
it("未配置、非 HTTPS、非固定授权域或错误RSA密钥均关闭", () => {
  expect(chinaLoginConfig("wechat", {})).toBeNull();
  expect(chinaLoginConfig("alipay", {})).toBeNull();
  env();
  expect(chinaLoginConfig("wechat")?.appId).toBe(wx.appId);
  expect(chinaLoginConfig("alipay")?.appId).toBe(ali.appId);
  vi.stubEnv("AUTH_WECHAT_ORIGIN", "http://localhost:3000");
  expect(chinaLoginConfig("wechat")).toBeNull();
  vi.stubEnv("AUTH_ALIPAY_ORIGIN", "https://different.example.com");
  expect(chinaLoginConfig("alipay")).toBeNull();
});
it("短 state 不可预测、绑定cookie/渠道/回调地址，错误不消耗正确请求，成功一次性", async () => {
  const auth = new URL(await reserveChinaState(wx, startUrl(wx), "cookie-one"));
  const state = auth.searchParams.get("state")!;
  expect(state).toMatch(/^[a-f0-9]{32}$/);
  expect(auth.hash).toBe("#wechat_redirect");
  expect(auth.searchParams.get("scope")).toBe("snsapi_login");
  expect(await restoreChinaCallback(wx, callbackUrl(wx, state), "wrong-cookie")).toBeNull();
  expect(await restoreChinaCallback(ali, callbackUrl(ali, state), "cookie-one")).toBeNull();
  expect(
    await restoreChinaCallback(
      wx,
      new URL(callbackUrl(wx, state).href.replace(origin, "https://evil.example.com")),
      "cookie-one",
    ),
  ).toBeNull();
  const duplicate = callbackUrl(wx, state);
  duplicate.searchParams.append("state", state);
  expect(await restoreChinaCallback(wx, duplicate, "cookie-one")).toBeNull();
  expect(
    (await restoreChinaCallback(wx, callbackUrl(wx, state), "cookie-one"))?.searchParams.get(
      "state",
    ),
  ).toBe("fixture-framework-state");
  expect(await restoreChinaCallback(wx, callbackUrl(wx, state), "cookie-one")).toBeNull();
  const second = new URL(await reserveChinaState(wx, startUrl(wx), "cookie-one")).searchParams.get(
    "state",
  )!;
  expect(second).not.toBe(state);
  now = 901;
  expect(await restoreChinaCallback(wx, callbackUrl(wx, second), "cookie-one")).toBeNull();
});
it("Alipay auth_code 只在自己回调转换，不允许重复或冒充 app_id", async () => {
  const state = new URL(await reserveChinaState(ali, startUrl(ali), "cookie")).searchParams.get(
    "state",
  )!;
  const bad = callbackUrl(ali, state);
  bad.searchParams.set("app_id", "9999999999999999");
  expect(await restoreChinaCallback(ali, bad, "cookie")).toBeNull();
  const bad2 = callbackUrl(ali, state);
  bad2.searchParams.set("code", "other");
  expect(await restoreChinaCallback(ali, bad2, "cookie")).toBeNull();
  const result = await restoreChinaCallback(ali, callbackUrl(ali, state), "cookie");
  expect(result?.searchParams.get("code")).toBe("fixture-code");
  expect(result?.searchParams.has("auth_code")).toBe(false);
});
it("微信通过官方固定 token 端点取得 app scoped openid；异常拒绝", async () => {
  const transport = vi.fn(async (_input: RequestInfo | URL, _init?: RequestInit) =>
    Response.json({
      access_token: "fixture-token",
      openid: "openid-fixture",
      scope: "snsapi_login",
    }),
  );
  const result = await exchangeWechat(wx, "fixture-code", transport as typeof fetch);
  const url = transport.mock.calls[0][0] as unknown as URL;
  expect(url.origin + url.pathname).toBe(WECHAT_TOKEN);
  expect(url.searchParams.get("appid")).toBe(wx.appId);
  expect(result.provider_identity).toBe(chinaIdentity(wx, "openid", "openid-fixture"));
  expect(result.provider_identity).not.toBe(
    chinaIdentity({ ...wx, appId: "wxabcdef0123456789" }, "openid", "openid-fixture"),
  );
  await expect(
    exchangeWechat(
      wx,
      "fixture-code",
      vi.fn(async () => Response.json({ errcode: 40029 })) as typeof fetch,
    ),
  ).rejects.toThrow();
});
it("支付宝RSA2请求有效、响应必须真签名，篡改/缺签/业务异常均拒绝", async () => {
  const transport = vi.fn(async (_url: RequestInfo | URL, init?: RequestInit) => {
    const params = Object.fromEntries(init!.body as URLSearchParams);
    expect(params.method).toBe("alipay.system.oauth.token");
    expect(params.grant_type).toBe("authorization_code");
    expect(params.code).toBe("fixture-code");
    expect(params.biz_content).toBeUndefined();
    expect(
      verify(
        "RSA-SHA256",
        Buffer.from(alipayCanonical(params)),
        appKey.publicKey,
        Buffer.from(params.sign, "base64"),
      ),
    ).toBe(true);
    return aliResponse({ code: "10000", access_token: "fixture-token", open_id: "alipay-open-id" });
  });
  expect((await exchangeAlipay(ali, "fixture-code", transport)).provider_identity).toBe(
    chinaIdentity(ali, "open_id", "alipay-open-id"),
  );
  await expect(
    exchangeAlipay(
      ali,
      "fixture-code",
      vi.fn(async () =>
        aliResponse({ code: "10000", access_token: "fixture-token", user_id: "123" }, false),
      ),
    ),
  ).rejects.toThrow();
  await expect(
    exchangeAlipay(
      ali,
      "fixture-code",
      vi.fn(async () =>
        Response.json({
          alipay_system_oauth_token_response: { access_token: "fixture-token", user_id: "123" },
        }),
      ),
    ),
  ).rejects.toThrow();
  await expect(
    exchangeAlipay(
      ali,
      "fixture-code",
      vi.fn(async () =>
        aliResponse({ code: "40004", access_token: "fixture-token", user_id: "123" }),
      ),
    ),
  ).rejects.toThrow();
});
it("实际 Auth.js 微信及支付宝回调经过原生state检查后创建会话，不发外部网络", async () => {
  env();
  const local = { id: 7, sessionVersion: 3, enabled: true, email: null, emailVerifiedAt: null };
  vi.mocked(provisionSocialAccount).mockResolvedValue(local);
  vi.mocked(findSocialAccount).mockResolvedValue(local);
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const u = new URL(input instanceof Request ? input.url : input.toString());
      calls.push(u.origin + u.pathname);
      if (u.origin + u.pathname === WECHAT_TOKEN)
        return Response.json({
          access_token: "fixture-token",
          openid: "openid-fixture",
          scope: "snsapi_login",
        });
      if (u.origin + u.pathname === ALIPAY_TOKEN) {
        const params = Object.fromEntries(init?.body as URLSearchParams);
        expect(
          verify(
            "RSA-SHA256",
            Buffer.from(alipayCanonical(params)),
            appKey.publicKey,
            Buffer.from(params.sign, "base64"),
          ),
        ).toBe(true);
        return aliResponse({
          code: "10000",
          access_token: "fixture-token",
          open_id: "ali-fixture",
        });
      }
      throw Error("Unexpected external request");
    }),
  );
  const { handlers } = await import("@/auth");
  const root = origin + "/api/auth/";
  for (const config of [wx, ali]) {
    const csrf = await handlers.GET(new NextRequest(root + "csrf"));
    const { csrfToken } = await csrf.json();
    const jar = new Map<string, string>();
    const store = (response: Response) => {
      for (const cookie of response.headers.getSetCookie()) {
        const pair = cookie.split(";")[0];
        jar.set(pair.split("=")[0], pair);
      }
    };
    const cookies = () => [...jar.values()].join("; ");
    store(csrf);
    const start = await handlers.POST(
      new NextRequest(root + "signin/" + config.provider, {
        method: "POST",
        headers: { cookie: cookies(), "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken, callbackUrl: "/account" }),
      }),
    );
    store(start);
    const cookie = jar.get(secureStateCookie)?.slice(secureStateCookie.length + 1);
    expect(cookie).toBeTruthy();
    const short = new URL(
      await reserveChinaState(config, start.headers.get("location")!, cookie),
    ).searchParams.get("state")!;
    const route = await import("@/app/api/auth/[...nextauth]/route");
    const invalid = await route.GET(
      new NextRequest(callbackUrl(config, short), { headers: { cookie: "invalid=1" } }),
    );
    expect(invalid.status).toBe(303);
    expect(invalid.headers.get("location")).toContain("OAuthCallback");
    const response = await route.GET(
      new NextRequest(callbackUrl(config, short), { headers: { cookie: cookies() } }),
    );
    const replay = await route.GET(
      new NextRequest(callbackUrl(config, short), { headers: { cookie: cookies() } }),
    );
    expect(replay.status).toBe(303);
    expect(response.headers.get("location")).toBe(origin + "/account");
    expect(
      response.headers.getSetCookie().some((c) => c.startsWith("__Secure-authjs.session-token=")),
    ).toBe(true);
    expect(provisionSocialAccount).toHaveBeenCalledWith(
      config.provider,
      config.provider === "wechat"
        ? chinaIdentity(wx, "openid", "openid-fixture")
        : chinaIdentity(ali, "open_id", "ali-fixture"),
      null,
    );
  }
  expect(calls).toEqual([WECHAT_TOKEN, ALIPAY_TOKEN]);

  // Link flow uses the genuine state generated by Auth.js. The short bridge
  // returns that exact state before the account ownership check and provider exchange.
  vi.mocked(changeSocialLink).mockResolvedValue("bound");
  linkMocks.auth.mockResolvedValue({ user: { id: "7" }, sessionVersion: 3 });
  for (const config of [wx, ali]) {
    const csrf = await handlers.GET(new NextRequest(root + "csrf"));
    const { csrfToken } = await csrf.json();
    const jar = new Map<string, string>();
    const store = (response: Response) => {
      for (const c of response.headers.getSetCookie()) {
        const pair = c.split(";")[0];
        jar.set(pair.split("=")[0], pair);
      }
    };
    const cookies = () => [...jar.values()].join("; ");
    store(csrf);
    const start = await handlers.POST(
      new NextRequest(root + "signin/" + config.provider, {
        method: "POST",
        headers: { cookie: cookies(), "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken, callbackUrl: "/account" }),
      }),
    );
    store(start);
    const cookie = jar.get(secureStateCookie)!.slice(secureStateCookie.length + 1);
    const original = new URL(start.headers.get("location")!).searchParams.get("state")!;
    const short = new URL(
      await reserveChinaState(config, start.headers.get("location")!, cookie),
    ).searchParams.get("state")!;
    const intent: LinkIntent = {
      provider: config.provider,
      action: "bind",
      userId: 7,
      sessionVersion: 3,
      stateHash: stateHash(original),
      cookieHash: stateHash(cookie),
    };
    await reserveLink(intent);
    jar.set(linkCookie, linkCookie + "=" + intent.stateHash);
    const route = await import("@/app/api/auth/[...nextauth]/route");
    const callback = () =>
      new NextRequest(callbackUrl(config, short), { headers: { cookie: cookies() } });
    const before = calls.length;
    const result = await route.GET(callback());
    expect(result.headers.get("location")).toBe(origin + "/account?social=bound");
    expect(changeSocialLink).toHaveBeenLastCalledWith(
      intent,
      config.provider === "wechat"
        ? chinaIdentity(wx, "openid", "openid-fixture")
        : chinaIdentity(ali, "open_id", "ali-fixture"),
    );
    expect(
      result.headers.getSetCookie().some((c) => c.startsWith("__Secure-authjs.session-token=")),
    ).toBe(false);
    expect(calls.length).toBe(before + 1);
    const replay = await route.GET(callback());
    expect(replay.status).toBe(303);
    expect(calls.length).toBe(before + 1);
  }
  expect(provisionSocialAccount).toHaveBeenCalledTimes(2);
  expect(changeSocialLink).toHaveBeenCalledTimes(2);
  expect(calls).toEqual([WECHAT_TOKEN, ALIPAY_TOKEN, WECHAT_TOKEN, ALIPAY_TOKEN]);
});
