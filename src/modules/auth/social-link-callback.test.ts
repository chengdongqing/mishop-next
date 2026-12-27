import { it, expect, vi } from "vite-plus/test";
import { NextRequest } from "next/server";
import { randomUUID } from "node:crypto";
import { stateHash, linkCookie, type LinkIntent } from "./social-link-state";
import { changeSocialLink } from "./social-link-repository";
import { provisionSocialAccount } from "./repository";
const mocks = vi.hoisted(() => ({ current: vi.fn(), read: vi.fn(), consume: vi.fn() }));
vi.mock("@/auth", async (original) => ({
  ...(await original<typeof import("@/auth")>()),
  auth: mocks.current,
}));
vi.mock("./social-link-state", async (original) => ({
  ...(await original<typeof import("./social-link-state")>()),
  readLink: mocks.read,
  consumeLink: mocks.consume,
}));
vi.mock("./social-link-repository", () => ({ changeSocialLink: vi.fn() }));
vi.mock("./repository", async (original) => ({
  ...(await original<typeof import("./repository")>()),
  provisionSocialAccount: vi.fn(),
}));
it("OAuth link verifies framework state and PKCE before binding current identity without session replacement", async () => {
  vi.stubEnv("AUTH_URL", "http://localhost");
  vi.stubEnv("AUTH_TRUST_HOST", "true");
  vi.stubEnv("AUTH_SECRET", randomUUID());
  vi.stubEnv("AUTH_GITHUB_ID", "fixture-client");
  vi.stubEnv("AUTH_GITHUB_SECRET", "fixture-secret");
  const fetchMock = vi.fn(async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : input.toString();
    if (url === "https://github.com/login/oauth/access_token")
      return Response.json({
        access_token: "synthetic-token",
        token_type: "bearer",
        scope: "read:user,user:email",
      });
    if (url === "https://api.github.com/user")
      return Response.json({ id: 123456789, login: "fixture" });
    throw Error("unexpected external endpoint");
  });
  vi.stubGlobal("fetch", fetchMock);
  try {
    const { handlers } = await import("@/auth");
    const { GET } = await import("@/app/api/auth/[...nextauth]/route");
    const base = "http://localhost/api/auth/";
    const csrf = await handlers.GET(new NextRequest(base + "csrf"));
    const { csrfToken } = await csrf.json();
    const jar = new Map(
      csrf.headers
        .getSetCookie()
        .map((c) => c.split(";")[0])
        .map((pair) => [pair.split("=")[0], pair]),
    );
    const start = await handlers.POST(
      new NextRequest(base + "signin/github", {
        method: "POST",
        headers: {
          cookie: [...jar.values()].join("; "),
          "Content-Type": "application/x-www-form-urlencoded",
        },
        body: new URLSearchParams({ csrfToken, callbackUrl: "/account" }),
      }),
    );
    for (const c of start.headers.getSetCookie()) {
      const pair = c.split(";")[0];
      jar.set(pair.split("=")[0], pair);
    }
    const state = new URL(start.headers.get("location")!).searchParams.get("state")!;
    const cookie = jar.get("authjs.state")!.slice("authjs.state=".length);
    const hash = stateHash(state);
    const intent: LinkIntent = {
      provider: "github",
      action: "bind",
      userId: 7,
      sessionVersion: 3,
      stateHash: hash,
      cookieHash: stateHash(cookie),
    };
    mocks.read.mockResolvedValue({ raw: JSON.stringify(intent), intent });
    mocks.consume.mockResolvedValue(true);
    vi.mocked(changeSocialLink).mockResolvedValue("bound");
    jar.set(linkCookie, linkCookie + "=" + hash);
    const callback = () =>
      new NextRequest(base + "callback/github?" + new URLSearchParams({ code: "fixture", state }), {
        headers: { cookie: [...jar.values()].join("; ") },
      });
    mocks.current.mockResolvedValue({ user: { id: "8" }, sessionVersion: 3 });
    expect((await GET(callback())).headers.get("location")).toBe("/account?social=failed");
    expect(fetchMock).not.toHaveBeenCalled();
    mocks.current.mockResolvedValue({ user: { id: "7" }, sessionVersion: 3 });
    const res = await GET(callback());
    expect(res.headers.get("location")).toBe("http://localhost/account?social=bound");
    expect(changeSocialLink).toHaveBeenCalledWith(intent, "123456789");
    expect(provisionSocialAccount).not.toHaveBeenCalled();
    expect(res.headers.getSetCookie().some((c) => c.startsWith("authjs.session-token="))).toBe(
      false,
    );
    mocks.read.mockResolvedValue("used");
    expect((await GET(callback())).headers.get("location")).toBe("/account?social=failed");
    expect(changeSocialLink).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  }
});
