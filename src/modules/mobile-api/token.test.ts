import { afterEach, beforeEach, expect, it, vi } from "vite-plus/test";
import { encode } from "next-auth/jwt";
const mock = vi.hoisted(() => ({
  validate: vi.fn(),
  create: vi.fn(),
  revoke: vi.fn(),
  audit: vi.fn(),
}));
vi.mock("@/modules/auth/device-sessions", () => ({
  validateTrackedSession: mock.validate,
  createTrackedSession: mock.create,
  revokeSignedSession: mock.revoke,
  sessionId: (value: unknown) =>
    typeof value === "string" && /^[a-f0-9]{64}$/.test(value) ? value : null,
  SESSION_MAX_AGE: 30 * 86400,
}));
vi.mock("@/modules/auth/session-cache-namespace", () => ({
  authCacheNamespace: () => "isolated-test-instance",
}));
vi.mock("@/modules/auth/login-events", () => ({ recordSuccessfulLogin: mock.audit }));
import {
  decodeMobileAccess,
  mintMobileAccess,
  registerMobileLogin,
  verifyMobileRequest,
} from "./token";
const secret = "test-only-mobile-credential-secret-not-production";
const principal = { userId: 17, version: 2, sessionId: "a".repeat(64) };
beforeEach(() => {
  vi.resetAllMocks();
  vi.stubEnv("AUTH_SECRET", secret);
  mock.validate.mockResolvedValue(true);
  mock.create.mockResolvedValue(principal.sessionId);
});
afterEach(() => vi.unstubAllEnvs());
it("encrypted mobile token roundtrips but fails wrong audience, browser salt, tampering or expiry", async () => {
  const { accessToken } = await mintMobileAccess(principal);
  expect(await decodeMobileAccess(accessToken)).toEqual(principal);
  expect(accessToken).not.toContain(principal.sessionId);
  const token = {
    sub: "17",
    sid: principal.sessionId,
    sessionVersion: 2,
    aud: "isolated-test-instance",
    type: "mishop-mobile-access",
  };
  expect(
    await decodeMobileAccess(
      await encode({ token, secret, salt: "authjs.session-token", maxAge: 60 }),
    ),
  ).toBeNull();
  expect(
    await decodeMobileAccess(
      await encode({
        token: { ...token, aud: "other" },
        secret,
        salt: "mishop-mobile-api-v1/access",
        maxAge: 60,
      }),
    ),
  ).toBeNull();
  expect(
    await decodeMobileAccess(
      await encode({ token, secret, salt: "mishop-mobile-api-v1/access", maxAge: -120 }),
    ),
  ).toBeNull();
  expect(await decodeMobileAccess("x" + accessToken)).toBeNull();
});
it("rejects revoked session and cookie-only input at bearer parser", async () => {
  const { accessToken } = await mintMobileAccess(principal);
  const request = new Request("https://shop.example.test/api/v1/me", {
    headers: { Authorization: "Bearer " + accessToken },
  });
  expect(await verifyMobileRequest(request)).toEqual(principal);
  expect(mock.validate).toHaveBeenCalledWith(
    principal.userId,
    principal.version,
    principal.sessionId,
  );
  mock.validate.mockResolvedValue(false);
  expect(await verifyMobileRequest(request)).toBeNull();
  expect(
    await verifyMobileRequest(
      new Request(request.url, { headers: { cookie: "authjs.session-token=foo" } }),
    ),
  ).toBeNull();
});
it("uses existing tracked device registry and does not audit the credential", async () => {
  const req = new Request("https://shop.example.test/api/v1/auth/login", {
    headers: { "user-agent": "Android" },
  });
  const response = await registerMobileLogin(req, { id: "17", sessionVersion: 2 }, "password");
  expect(response?.principal).toEqual(principal);
  expect(mock.create).toHaveBeenCalledWith(
    17,
    2,
    "password",
    { browserFamily: "Unknown", osFamily: "Android" },
    undefined,
  );
  expect(mock.audit).toHaveBeenCalledWith(17, "password", expect.any(Object));
  expect(JSON.stringify(mock.audit.mock.calls)).not.toContain(response?.accessToken);
});

it("limits rotating sessions to 15 minutes and separates browser access from bearer", async () => {
  const now = Date.now();
  const web = await mintMobileAccess(principal, "web");
  const native = await mintMobileAccess(principal, "native");
  expect(Date.parse(native.expiresAt) - now).toBeLessThan(901000);
  expect(await decodeMobileAccess(web.accessToken)).toBeNull();
  expect(await decodeMobileAccess(native.accessToken, true)).toBeNull();
  expect(await decodeMobileAccess(web.accessToken, true)).toEqual(principal);
  vi.useFakeTimers();
  try {
    vi.setSystemTime(now + 901000);
    expect(await decodeMobileAccess(native.accessToken)).toBeNull();
    expect(await decodeMobileAccess(web.accessToken, true)).toBeNull();
  } finally {
    vi.useRealTimers();
  }
});
