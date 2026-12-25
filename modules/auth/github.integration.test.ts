import { expect, it, vi } from "vite-plus/test";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
import { closeDatabase } from "@/infrastructure/database";
import {
  githubId,
  provisionGithubAccount,
  findGithubAccount,
  provisionSocialAccount,
  findSocialAccount,
  bindSocialVerifiedEmail,
} from "./repository";
it("只接受 GitHub 稳定账号 ID", () => {
  expect(githubId("1234")).toBe("1234");
  expect(githubId(1234)).toBe("1234");
  for (const invalid of ["0", "1e5", "01", "1.2", "email@example.invalid", null, Infinity])
    expect(githubId(invalid)).toBeNull();
});
it.skipIf(process.env.MISHOP_AUTH_FIXTURE !== "1")(
  "GitHub 并发首次登录只创建一个无手机号、无密码、无权限的本地身份",
  async () => {
    const url = new URL(process.env.TEST_DATABASE_URL!);
    if (url.hostname !== "127.0.0.1" || url.port === "3306" || url.pathname !== "/mishop_test")
      throw new Error("not disposable fixture");
    vi.stubEnv("DATABASE_URL", url.toString());
    const id = "987654321";
    try {
      const [a, b] = await Promise.all([
        provisionGithubAccount(id, "Fixture"),
        provisionGithubAccount(id, "Fixture"),
      ]);
      expect(a?.id).toBe(b?.id);
      expect(a?.enabled).toBe(true);
      expect((await findGithubAccount(id))?.id).toBe(a?.id);
      const { getDatabase } = await import("@/infrastructure/database");
      const { users } = await import("@/lib/schema");
      const { eq } = await import("drizzle-orm");
      const [row] = await getDatabase()
        .select({ phone: users.phone, email: users.email, password: users.password })
        .from(users)
        .where(eq(users.id, a!.id));
      expect(row).toEqual({ phone: null, email: null, password: null });
      const google = await provisionSocialAccount("google", id, "Google fixture");
      expect(google?.id).not.toBe(a?.id);
      expect((await findSocialAccount("google", id))?.id).toBe(google?.id);
      expect((await findSocialAccount("github", id))?.id).toBe(a?.id);
      await bindSocialVerifiedEmail(a!.id, "owned@example.invalid");
      await bindSocialVerifiedEmail(google!.id, "owned@example.invalid");
      expect((await findSocialAccount("github", id))?.email).toBe("owned@example.invalid");
      expect((await findSocialAccount("google", id))?.email).toBeNull();
      await bindSocialVerifiedEmail(google!.id, "google@example.invalid");
      expect((await findSocialAccount("google", id))?.email).toBe("google@example.invalid");
      const upper = await provisionSocialAccount("google", "FixtureCase", "Case test");
      expect(upper?.id).toBeTruthy();
      // Case-insensitive DB collation may disallow the conflicting external ID,
      // but must never match a different subject or adopt the existing account.
      expect(await findSocialAccount("google", "fixturecase")).toBeUndefined();
    } finally {
      await closeDatabase();
      vi.unstubAllEnvs();
    }
  },
);
it("Auth.js GitHub OAuth 入口在配置后生成官方授权 URL、state 和 PKCE，不请求外部服务", async () => {
  vi.stubEnv("AUTH_SECRET", randomUUID());
  vi.stubEnv("AUTH_TRUST_HOST", "true");
  vi.stubEnv("AUTH_URL", "http://localhost");
  vi.stubEnv("AUTH_GITHUB_ID", "fixture-client");
  vi.stubEnv("AUTH_GITHUB_SECRET", "fixture-secret");
  try {
    const { handlers } = await import("@/auth");
    const root = "http://localhost/api/auth/";
    const providers = await (await handlers.GET(new NextRequest(root + "providers"))).json();
    expect(providers.github.callbackUrl).toBe(root + "callback/github");
    const csrf = await handlers.GET(new NextRequest(root + "csrf"));
    const { csrfToken } = await csrf.json();
    const cookie = csrf.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const response = await handlers.POST(
      new NextRequest(root + "signin/github", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken, callbackUrl: "/account" }),
      }),
    );
    const redirect = new URL(response.headers.get("location")!);
    expect(redirect.origin).toBe("https://github.com");
    expect(redirect.searchParams.get("redirect_uri")).toBe(root + "callback/github");
    expect(redirect.searchParams.get("scope")).toBe("read:user user:email");
    expect(redirect.searchParams.get("state")).toBeTruthy();
    expect(redirect.searchParams.get("code_challenge")).toBeTruthy();
  } finally {
    vi.unstubAllEnvs();
  }
});
