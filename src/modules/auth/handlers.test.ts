import { it, expect, vi } from "vite-plus/test";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";

vi.mock("./device-sessions", async (original) => ({
  ...(await original<typeof import("./device-sessions")>()),
  createTrackedSession: vi.fn(async () => "a".repeat(64)),
  validateTrackedSession: vi.fn(),
}));
vi.mock("./login-events", () => ({ recordSuccessfulLogin: vi.fn() }));
vi.mock("./repository", () => ({
  sessionIsCurrent: vi.fn(),
  findPasswordAccount: vi.fn(),
  findEmailAccount: vi.fn(),
  findDisabledReason: vi.fn(),
}));
it("Auth.js 会话只包含用户 ID，撤销后再次读取为空", async () => {
  vi.stubEnv("AUTH_SECRET", randomUUID());
  vi.stubEnv("AUTH_TRUST_HOST", "true");
  vi.stubEnv("AUTH_URL", "http://localhost");
  try {
    const { handlers } = await import("@/auth");

    const { findPasswordAccount } = await import("./repository");
    const { validateTrackedSession } = await import("./device-sessions");
    const root = "http://localhost/api/auth/";
    const csrf = await handlers.GET(new NextRequest(root + "csrf"));
    const { csrfToken } = await csrf.json();
    const cookie = csrf.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    vi.mocked(findPasswordAccount).mockResolvedValue({
      id: 7,
      sessionVersion: 3,
      enabled: true,
      password: await bcrypt.hash("test1234", 4),
    });
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    try {
      const providers = await (await handlers.GET(new NextRequest(root + "providers"))).json();
      expect(providers).not.toHaveProperty("legacy-password");
      const removed = await handlers.POST(
        new NextRequest(root + "callback/legacy-password", {
          method: "POST",
          headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({ csrfToken, identifier: "13800000000", password: "test1234" }),
        }),
      );
      expect(
        removed.headers.getSetCookie().some((c) => c.startsWith("authjs.session-token=")),
      ).toBe(false);
      const unagreed = await handlers.POST(
        new NextRequest(root + "callback/password", {
          method: "POST",
          headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
          body: new URLSearchParams({
            csrfToken,
            identifier: "test@example.invalid",
            password: "test1234",
          }),
        }),
      );
      expect(
        unagreed.headers.getSetCookie().some((c) => c.startsWith("authjs.session-token=")),
      ).toBe(false);
      expect(findPasswordAccount).not.toHaveBeenCalled();
      for (const provider of ["password", "email-code"]) {
        const invalid = await handlers.POST(
          new NextRequest(root + "callback/" + provider, {
            method: "POST",
            headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
            body: new URLSearchParams({ csrfToken, id: "7", sessionVersion: "3" }),
          }),
        );
        expect(invalid.headers.get("location")).toContain("CredentialsSignin");
        expect(
          invalid.headers.getSetCookie().some((c) => c.startsWith("authjs.session-token=")),
        ).toBe(false);
      }
    } finally {
      log.mockRestore();
    }

    const response = await handlers.POST(
      new NextRequest(root + "callback/password", {
        method: "POST",
        headers: {
          cookie,
          "Content-Type": "application/x-www-form-urlencoded",
          "x-forwarded-for": "203.0.113.8",
          "user-agent": "Mozilla/5.0 (X11; Linux x86_64) Firefox/130.0",
        },
        body: new URLSearchParams({
          csrfToken,
          identifier: "test@example.invalid",
          password: "test1234",
          agreed: "1",
          timezone: "Asia/Shanghai",
        }),
      }),
    );
    const { recordSuccessfulLogin } = await import("./login-events");
    expect(recordSuccessfulLogin).toHaveBeenCalledExactlyOnceWith(7, "password", {
      sourceIp: "203.0.113.8",
      ipSource: "unverified_proxy",
      timezone: "Asia/Shanghai",
      userAgent: "Firefox · Linux",
    });
    const sessionCookie = response.headers
      .getSetCookie()
      .find((c) => c.startsWith("authjs.session-token="))
      ?.split(";")[0];
    expect(sessionCookie).toBeTruthy();
    const read = async () =>
      (
        await handlers.GET(
          new NextRequest(root + "session", { headers: { cookie: sessionCookie! } }),
        )
      ).json();
    vi.mocked(validateTrackedSession).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await read()).user).toEqual({ id: "7" });
    expect(validateTrackedSession).toHaveBeenCalledWith(7, 3, "a".repeat(64));
    expect(await read()).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});
