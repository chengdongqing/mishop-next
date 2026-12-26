import { expect, it, vi } from "vite-plus/test";
import { generateKeyPairSync } from "node:crypto";
import { startSocialLink } from "@/app/account/(home)/social-link-action";
import { chinaCallback, chinaLoginConfig } from "./china-oauth-config";
import { ALIPAY_AUTHORIZE, WECHAT_AUTHORIZE } from "./china-oauth-protocol";
import { secureStateCookie } from "./china-oauth-state";
import { stateHash, linkCookie } from "./social-link-state";

const fake = vi.hoisted(() => ({
  auth: vi.fn(),
  signIn: vi.fn(),
  unstable_update: vi.fn(),
  cookieGet: vi.fn(),
  cookieSet: vi.fn(),
  redisSet: vi.fn(),
  unlink: vi.fn(),
}));
vi.mock("@/auth", () => ({
  auth: fake.auth,
  signIn: fake.signIn,
  unstable_update: fake.unstable_update,
}));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: fake.cookieGet, set: fake.cookieSet }),
}));
vi.mock("next/navigation", () => ({
  redirect: (target: string) => {
    throw Error("redirect:" + target);
  },
}));
vi.mock("@/infrastructure/redis", () => ({ getRedis: () => ({ set: fake.redisSet }) }));
vi.mock("./social-link-repository", () => ({ unlinkSocialAccount: fake.unlink }));

it("China link server action reserves original state, then emits provider short nonce with secure intent cookie", async () => {
  const app = generateKeyPairSync("rsa", { modulusLength: 2048 }),
    platform = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const origin = "https://fixture.example.com";
  for (const [key, value] of Object.entries({
    AUTH_URL: origin,
    AUTH_SECRET: "synthetic-secret",
    AUTH_WECHAT_ORIGIN: origin,
    AUTH_WECHAT_ID: "wx0123456789abcdef",
    AUTH_WECHAT_SECRET: "0123456789abcdef0123456789abcdef",
    AUTH_ALIPAY_ORIGIN: origin,
    AUTH_ALIPAY_ID: "1234567890123456",
    AUTH_ALIPAY_PRIVATE_KEY: app.privateKey.export({ type: "pkcs8", format: "pem" }).toString(),
    AUTH_ALIPAY_PUBLIC_KEY: platform.publicKey.export({ type: "spki", format: "pem" }).toString(),
  }))
    vi.stubEnv(key, value);
  fake.auth.mockResolvedValue({ user: { id: "7" }, sessionVersion: 3 });
  fake.cookieGet.mockImplementation((name) =>
    name === secureStateCookie ? { value: "fixture-framework-cookie" } : undefined,
  );
  fake.redisSet.mockResolvedValue("OK");
  try {
    for (const provider of ["wechat", "alipay"] as const) {
      const cfg = chinaLoginConfig(provider)!;
      expect(cfg).toBeTruthy();
      fake.redisSet.mockClear();
      fake.cookieSet.mockClear();
      const original = "framework-state-" + provider;
      const endpoint = provider === "wechat" ? WECHAT_AUTHORIZE : ALIPAY_AUTHORIZE;
      fake.signIn.mockResolvedValue(
        endpoint +
          "?" +
          new URLSearchParams({
            [provider === "wechat" ? "appid" : "app_id"]: cfg.appId,
            redirect_uri: chinaCallback(cfg),
            state: original,
          }),
      );
      const form = new FormData();
      form.set("provider", provider);
      form.set("action", "bind");
      let target = "";
      try {
        await startSocialLink(form);
      } catch (error) {
        target = String(error).replace(/^Error: redirect:/, "");
      }
      const url = new URL(target);
      expect(url.origin + url.pathname).toBe(endpoint);
      expect(url.searchParams.get("state")).toMatch(/^[a-f0-9]{32}$/);
      expect(url.searchParams.get("state")).not.toBe(original);
      const bridge = fake.redisSet.mock.calls.find((call) =>
        String(call[0]).startsWith("auth:oauth-state:"),
      );
      expect(JSON.parse(bridge![1]).state).toBe(original);
      const intent = fake.redisSet.mock.calls.find(
        (call) => call[0] === "auth:social-link:" + stateHash(original),
      );
      expect(JSON.parse(intent![1])).toEqual({
        provider,
        action: "bind",
        userId: 7,
        sessionVersion: 3,
        stateHash: stateHash(original),
        cookieHash: stateHash("fixture-framework-cookie"),
      });
      expect(fake.cookieSet).toHaveBeenCalledWith(
        linkCookie,
        stateHash(original),
        expect.objectContaining({ httpOnly: true, secure: true, sameSite: "lax" }),
      );
    }
    vi.stubEnv("AUTH_WECHAT_ID", "");
    fake.signIn.mockClear();
    const disabled = new FormData();
    disabled.set("provider", "wechat");
    disabled.set("action", "bind");
    await expect(startSocialLink(disabled)).rejects.toThrow("redirect:/account?social=failed");
    expect(fake.signIn).not.toHaveBeenCalled();
    disabled.set("action", "unbind");
    fake.unlink.mockResolvedValue("unbound");
    fake.unstable_update.mockResolvedValue({ user: { id: "7" }, sessionVersion: 4 });
    await expect(startSocialLink(disabled)).rejects.toThrow("redirect:/account?social=unbound");
    expect(fake.unlink).toHaveBeenCalledWith(7, 3, "wechat");
    expect(fake.signIn).not.toHaveBeenCalled();
  } finally {
    vi.unstubAllEnvs();
  }
});
