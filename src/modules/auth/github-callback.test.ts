import { it, expect, vi } from "vite-plus/test";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { provisionSocialAccount, bindSocialVerifiedEmail, findSocialAccount } from "./repository";
const local = { id: 7, sessionVersion: 3, enabled: true, email: null, emailVerifiedAt: null };
vi.mock("./repository", async (importOriginal) => {
  const real = await importOriginal<typeof import("./repository")>();
  return {
    ...real,
    provisionSocialAccount: vi.fn(),
    bindSocialVerifiedEmail: vi.fn(),
    findSocialAccount: vi.fn(),
    sessionIsCurrent: vi.fn(),
  };
});
vi.mock("./device-sessions", async (original) => ({
  ...(await original<typeof import("./device-sessions")>()),
  createTrackedSession: vi.fn(async () => "a".repeat(64)),
}));
vi.mock("./login-events", () => ({ recordSuccessfulLogin: vi.fn() }));
vi.mock("./social-link-state", async (original) => ({
  ...(await original<typeof import("./social-link-state")>()),
  readLink: vi.fn(async () => null),
}));
it("真实 Auth.js GitHub 回调拿到 access_token、官方已验证主邮箱并绑定局部身份", async () => {
  vi.stubEnv("AUTH_URL", "http://localhost");
  vi.stubEnv("AUTH_TRUST_HOST", "true");
  vi.stubEnv("AUTH_SECRET", randomUUID());
  vi.stubEnv("AUTH_GITHUB_ID", "fixture-client");
  vi.stubEnv("AUTH_GITHUB_SECRET", "fixture-secret");
  vi.mocked(provisionSocialAccount).mockResolvedValue(local);
  vi.mocked(bindSocialVerifiedEmail).mockResolvedValue("bound");
  vi.mocked(findSocialAccount).mockResolvedValue(local);
  const calls: string[] = [];
  vi.stubGlobal(
    "fetch",
    vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = input instanceof Request ? input.url : input.toString();
      calls.push(url);
      if (url === "https://github.com/login/oauth/access_token")
        return Response.json({
          access_token: "fixture-github-access",
          token_type: "bearer",
          scope: "read:user,user:email",
        });
      if (url === "https://api.github.com/user") {
        expect(new Headers(init?.headers).get("authorization")).toBe(
          "Bearer fixture-github-access",
        );
        return Response.json({
          id: 987654321,
          login: "fixture",
          name: "Fixture",
          email: "not-trusted@example.invalid",
        });
      }
      if (url === "https://api.github.com/user/emails") {
        expect(new Headers(init?.headers).get("authorization")).toBe(
          "Bearer fixture-github-access",
        );
        return Response.json([
          { email: "verified@example.invalid", primary: true, verified: true },
        ]);
      }
      throw Error("unexpected external URL");
    }),
  );
  try {
    const { handlers } = await import("@/auth");
    const root = "http://localhost/api/auth/";
    const csrf = await handlers.GET(new NextRequest(root + "csrf"));
    const { csrfToken } = await csrf.json();
    const cookie = csrf.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const start = await handlers.POST(
      new NextRequest(root + "signin/github", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken, callbackUrl: "/account" }),
      }),
    );
    const state = new URL(start.headers.get("location")!).searchParams.get("state");
    expect(state).toBeTruthy();
    const jar = new Map<string, string>();
    for (const pair of [
      ...cookie.split("; "),
      ...start.headers.getSetCookie().map((c) => c.split(";")[0]),
    ])
      jar.set(pair.split("=")[0], pair);
    const callbackCookies = [...jar.values()].join("; ");
    const { GET } = await import("@/app/api/auth/[...nextauth]/route");
    const { recordSuccessfulLogin } = await import("./login-events");
    const callback = await GET(
      new NextRequest(
        root + "callback/github?" + new URLSearchParams({ code: "fixture-code", state: state! }),
        {
          headers: {
            cookie: callbackCookies + "; mishop_login_timezone=Asia%2FShanghai",
            "x-forwarded-for": "203.0.113.7",
            "user-agent":
              "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/130.0 Safari/537.36",
          },
        },
      ),
    );
    expect(recordSuccessfulLogin).toHaveBeenCalledExactlyOnceWith(7, "github", {
      sourceIp: "203.0.113.7",
      ipSource: "unverified_proxy",
      timezone: "Asia/Shanghai",
      userAgent: "Chrome · macOS",
    });
    expect(
      callback.headers.getSetCookie().some((c) => c.startsWith("mishop_login_timezone=;")),
    ).toBe(true);
    expect(callback.headers.get("location")).toBe("http://localhost/account");
    expect(provisionSocialAccount).toHaveBeenCalledWith("github", "987654321", "Fixture");
    expect(bindSocialVerifiedEmail).toHaveBeenCalledWith(7, "verified@example.invalid");
    expect(calls).toEqual([
      "https://github.com/login/oauth/access_token",
      "https://api.github.com/user",
      "https://api.github.com/user/emails",
    ]);
    expect(callback.headers.getSetCookie().some((c) => c.startsWith("authjs.session-token="))).toBe(
      true,
    );
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
