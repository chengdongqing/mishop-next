import { it, vi, expect, afterEach } from "vite-plus/test";
import { sessionMode, deliverSession, setSessionCookies } from "./session-mode";
const set = vi.hoisted(() => vi.fn());
vi.mock("next/headers", () => ({ cookies: async () => ({ set }) }));
afterEach(() => {
  vi.unstubAllEnvs();
  vi.clearAllMocks();
});
const origin = "https://shop.example.test";
function post(mode: string, headers: Record<string, string> = {}, base = origin) {
  return new Request(base + "/api/v1/auth/refresh", {
    method: "POST",
    headers: { "X-MiShop-Session": mode, ...headers },
  });
}
it("requires exact Web origin and keeps refresh and access out of browser JSON", async () => {
  vi.stubEnv("AUTH_URL", origin);
  expect(() => sessionMode(post("native", {}, "http://shop.example.test"))).toThrow(
    "secure_origin_required",
  );
  const req = post("web", { origin });
  expect(sessionMode(req)).toBe("web");
  const invalid: Record<string, string>[] = [
    {},
    { origin: "https://other.example.test" },
    { origin, "sec-fetch-site": "cross-site" },
    { origin, authorization: "Bearer bad" },
  ];
  for (const headers of invalid) {
    expect(() => sessionMode(post("web", headers))).toThrow();
  }
  expect(() => sessionMode(post("native", { origin }))).toThrow();
  const times = { expiresAt: "2030-01-01T00:00:00Z", refreshExpiresAt: "2030-01-30T00:00:00Z" };
  const data = { accessToken: "access", refreshToken: "refresh", ...times };
  expect(await deliverSession(req, "web", data)).toEqual(times);
  for (const key of ["access", "refresh"]) {
    expect(set).toHaveBeenCalledWith(
      "__Host-mishop-" + key,
      key,
      expect.objectContaining({ httpOnly: true, sameSite: "strict", secure: true, path: "/" }),
    );
  }
  await setSessionCookies(req);
  expect(set).toHaveBeenCalledWith(
    "__Host-mishop-refresh",
    "",
    expect.objectContaining({ expires: new Date(0) }),
  );
  expect(await deliverSession(post("native"), "native", data)).toEqual(data);
  expect(set).toHaveBeenCalledTimes(4);
});
it("allows cleartext transport only in explicit loopback development", () => {
  const local = "http://127.0.0.1:3123";
  const req = post("web", { origin: local }, local);
  vi.stubEnv("AUTH_URL", local);
  vi.stubEnv("MISHOP_MOBILE_DEV_HTTP", "1");
  vi.stubEnv("NODE_ENV", "production");
  expect(() => sessionMode(req)).toThrow("secure_origin_required");
  vi.stubEnv("NODE_ENV", "development");
  expect(sessionMode(req)).toBe("web");
  vi.stubEnv("MISHOP_MOBILE_DEV_HTTP", "");
  expect(() => sessionMode(req)).toThrow();
});
