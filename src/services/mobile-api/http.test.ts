import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
const mocks = vi.hoisted(() => ({
  bearer: vi.fn(),
  cookie: vi.fn(),
  access: vi.fn(),
  auth: vi.fn(),
  validate: vi.fn(),
}));
vi.mock("next/headers", () => ({ cookies: async () => ({ get: mocks.cookie }) }));
vi.mock("@/modules/mobile-api/token", () => ({
  verifyMobileRequest: mocks.bearer,
  verifyAccess: mocks.access,
}));
vi.mock("@/auth", () => ({ auth: mocks.auth }));
vi.mock("@/modules/auth/device-sessions", () => ({
  validateTrackedSession: mocks.validate,
  sessionId: (value: unknown) =>
    typeof value === "string" && /^[a-f0-9]{64}$/.test(value) ? value : null,
}));
import { api, apiHeaders, browserCookieAllowed, json, privateApi, query } from "./http";
import { mobilePrincipal } from "@/modules/mobile-api/context";

const origin = "https://shop.example.test",
  path = origin + "/api/v1/me";
const sid = "f".repeat(64);
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_URL", origin);
  vi.stubEnv("MISHOP_MOBILE_WEB_ORIGINS", "https://mobile.example.test");
  mocks.bearer.mockResolvedValue(null);
  mocks.auth.mockResolvedValue({ user: { id: "7" }, sessionId: sid, sessionVersion: 1 });
  mocks.validate.mockResolvedValue(true);
});
afterEach(() => vi.unstubAllEnvs());
describe("mobile API boundary", () => {
  const handler = privateApi(async () => ({ userId: mobilePrincipal.getStore()?.userId }));
  it("never falls back to an unrelated storefront account in rotating Web mode", async () => {
    const request = new Request(path, {
      headers: {
        "x-mishop-session": "web",
        "sec-fetch-site": "same-origin",
        cookie: "authjs.session-token=another",
      },
    });
    expect((await handler(request)).status).toBe(401);
    mocks.cookie.mockReturnValue({ value: "access" });
    mocks.access
      .mockResolvedValueOnce(null)
      .mockResolvedValueOnce({ userId: 19, version: 2, sessionId: sid });
    expect((await handler(request)).status).toBe(401);
    expect(await (await handler(request)).json()).toEqual({ userId: 19 });
    expect(mocks.access).toHaveBeenCalledWith("access", true);
    expect(mocks.auth).not.toHaveBeenCalled();
  });
  it("strictly validates bearer even when a valid browser cookie exists", async () => {
    const req = new Request(path, {
      headers: {
        authorization: "Bearer wrong",
        cookie: "user-session",
        origin,
        "sec-fetch-site": "same-origin",
      },
    });
    const reply = await handler(req);
    expect(reply.status).toBe(401);
    expect(mocks.auth).not.toHaveBeenCalled();
  });
  it("does not trust caller supplied principal or cookie without same-origin browser metadata", async () => {
    expect(
      (await handler(new Request(path, { headers: { cookie: "abc", "x-user-id": "7" } }))).status,
    ).toBe(401);
    expect(mocks.auth).not.toHaveBeenCalled();
    expect(
      browserCookieAllowed(new Request(path, { headers: { "sec-fetch-site": "cross-site" } })),
    ).toBe(false);
  });
  it("accepts only verified tracked home-origin browser session", async () => {
    const req = new Request(path, { headers: { cookie: "abc", "sec-fetch-site": "same-origin" } });
    const reply = await handler(req);
    expect(reply.status).toBe(200);
    expect(await reply.json()).toEqual({ userId: 7 });
    expect(mocks.validate).toHaveBeenCalledWith(7, 1, sid);
    expect(mobilePrincipal.getStore()).toBeUndefined();
    mocks.validate.mockResolvedValue(false);
    expect((await handler(req)).status).toBe(401);
  });
  it("allows configured cross-origin bearer without cookie credentials", async () => {
    mocks.bearer.mockResolvedValue({ userId: 8, version: 1, sessionId: sid });
    const remote = "https://mobile.example.test";
    const req = new Request(path, {
      headers: { authorization: "Bearer valid", origin: remote, "sec-fetch-site": "cross-site" },
    });
    const reply = await handler(req);
    expect(await reply.json()).toEqual({ userId: 8 });
    expect(reply.headers.get("access-control-allow-origin")).toBe(remote);
    expect(reply.headers.get("access-control-allow-credentials")).toBeNull();
    expect(
      (
        await handler(
          new Request(path, {
            headers: { origin: remote, cookie: "abc", "sec-fetch-site": "cross-site" },
          }),
        )
      ).status,
    ).toBe(401);
    expect(
      (
        await handler(
          new Request(path, { headers: { origin: "https://mobile.example.test.evil.test" } }),
        )
      ).status,
    ).toBe(403);
  });
  it("bounded JSON parser and non-cacheable errors", async () => {
    const handler = api(async (req) => json(req, z.strictObject({ value: z.string() }), 40));
    const req = (body: string, contentType = "application/json") =>
      new Request(path, { method: "POST", headers: { "content-type": contentType }, body });
    expect((await handler(req("{}", "text/plain"))).status).toBe(415);
    expect((await handler(req("not JSON"))).status).toBe(400);
    expect((await handler(req(JSON.stringify({ value: "a".repeat(100) })))).status).toBe(413);
    const response = await handler(req('{"value":"ok","userId":99}'));
    expect(response.status).toBe(400);
    expect(response.headers.get("cache-control")).toContain("no-store");
    expect(
      apiHeaders(new Request(path, { headers: { origin: "null" } })).has(
        "access-control-allow-origin",
      ),
    ).toBe(false);
  });
  it("rejects repeated or unknown query parameters", async () => {
    const get = api(async (req) => query(req, z.strictObject({ q: z.string().optional() })));
    expect((await get(new Request(path + "?q=1&q=2"))).status).toBe(400);
    expect((await get(new Request(path + "?userId=7"))).status).toBe(400);
  });
});
