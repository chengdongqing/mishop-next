import { beforeEach, expect, it, vi } from "vite-plus/test";
const mock = vi.hoisted(() => ({
  verify: vi.fn(),
  validate: vi.fn(),
  auth: vi.fn(),
  signIn: vi.fn(),
  create: vi.fn(),
  consume: vi.fn(),
  approve: vi.fn(),
  inspect: vi.fn(),
  cookie: vi.fn(),
  setCookie: vi.fn(),
  admit: vi.fn(),
}));
vi.mock("@/modules/mobile-api/token", () => ({ verifyMobileRequest: mock.verify }));
vi.mock("@/modules/auth/device-sessions", () => ({
  validateTrackedSession: mock.validate,
  sessionId: (s: unknown) => (typeof s === "string" ? s : null),
}));
vi.mock("@/auth", () => ({ auth: mock.auth, signIn: mock.signIn }));
vi.mock("next/headers", () => ({
  cookies: async () => ({ get: mock.cookie, set: mock.setCookie }),
}));
vi.mock("@/modules/mobile-api/admission", () => ({ admitted: mock.admit }));
vi.mock("@/modules/mobile-api/qr-image", () => ({
  qrImageDataUrl: async () => "data:image/png;base64,test",
}));
vi.mock("@/modules/mobile-api/qr-state", () => ({
  validChallenge: (s: unknown) => typeof s === "string" && /^[a-f0-9]{64}$/.test(s),
  qrLifetimeSeconds: 120,
  createQrChallenge: mock.create,
  consumeQrChallenge: mock.consume,
  approveQrChallenge: mock.approve,
  inspectQrChallenge: mock.inspect,
}));
import { qrApprove, qrComplete, qrCreate } from "./qr";
import { qrSignInGrant } from "@/modules/mobile-api/qr-context";
const id = "1".repeat(64),
  secret = "2".repeat(64),
  sid = "3".repeat(64);
const base = "http://localhost/api/v1/qr-login";
const ctx = { params: Promise.resolve({ id }) };
const request = (path: string, body: object, authorization?: string) =>
  new Request(base + path, {
    method: "POST",
    headers: { "Content-Type": "application/json", ...(authorization ? { authorization } : {}) },
    body: JSON.stringify(body),
  });
beforeEach(() => {
  vi.resetAllMocks();
  mock.auth.mockResolvedValue(null);
  mock.admit.mockResolvedValue(true);
  mock.cookie.mockReturnValue({ value: id + "." + secret });
  mock.verify.mockResolvedValue({ userId: 7, version: 2, sessionId: sid });
  mock.consume.mockResolvedValue({ userId: 7, version: 2, sessionId: sid });
  mock.validate.mockResolvedValue(true);
  mock.approve.mockResolvedValue("approved");
  mock.create.mockResolvedValue({ id, secret, code: "123456", expiresAt: "2026-12-27T00:00:00Z" });
});
it("requires explicit browser and phone consent", async () => {
  expect((await qrCreate(request("", { agreed: false }))).status).toBe(400);
  expect(mock.create).not.toHaveBeenCalled();
  expect(
    (
      await qrApprove(
        request("/approve", { code: "123456", confirmed: false }, "Bearer valid"),
        ctx,
      )
    ).status,
  ).toBe(400);
  expect(mock.approve).not.toHaveBeenCalled();
});
it("sets independent HttpOnly cookie without exposing it in public body", async () => {
  const response = await qrCreate(request("", { agreed: true }));
  expect(response.status).toBe(200);
  expect(response.headers.get("set-cookie")).toContain("HttpOnly");
  expect(response.headers.get("set-cookie")).toContain("SameSite=strict");
  const body = await response.json();
  expect(body).toHaveProperty("qrPayload", "mishop://login?challenge=" + id);
  expect(JSON.stringify(body)).not.toContain(secret);
});
it("source revocation prevents new browser session", async () => {
  mock.validate.mockResolvedValue(false);
  expect((await qrComplete(request("/complete", {}), ctx)).status).toBe(409);
  expect(mock.signIn).not.toHaveBeenCalled();
});
it("approved exchange only establishes a scoped trusted web identity", async () => {
  mock.signIn.mockImplementation(async () => {
    expect(qrSignInGrant.getStore()).toMatchObject({
      id: "7",
      sessionVersion: 2,
      sourceSessionId: sid,
      used: false,
    });
  });
  expect((await qrComplete(request("/complete", {}), ctx)).status).toBe(200);
  expect(mock.consume).toHaveBeenCalledWith(id, secret);
  expect(mock.signIn).toHaveBeenCalledWith("qr-mobile", { redirect: false, redirectTo: "/" });
  expect(qrSignInGrant.getStore()).toBeUndefined();
  mock.consume.mockResolvedValue(null);
  expect((await qrComplete(request("/complete", {}), ctx)).status).toBe(409);
});
