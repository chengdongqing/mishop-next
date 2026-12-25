import { it, expect, vi } from "vite-plus/test";
import bcrypt from "bcryptjs";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";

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
  try {
    const { handlers } = await import("@/auth");

    const { sessionIsCurrent, findPasswordAccount } = await import("./repository");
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
      for (const provider of ["password", "email-code", "legacy-password"]) {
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
        headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({
          csrfToken,
          identifier: "test@example.invalid",
          password: "test1234",
        }),
      }),
    );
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
    vi.mocked(sessionIsCurrent).mockResolvedValueOnce(true).mockResolvedValueOnce(false);
    expect((await read()).user).toEqual({ id: "7" });
    expect(sessionIsCurrent).toHaveBeenCalledWith(7, 3);
    expect(await read()).toBeNull();
  } finally {
    vi.unstubAllEnvs();
  }
});
