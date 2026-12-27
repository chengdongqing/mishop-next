import { expect, it, vi } from "vite-plus/test";
import { googleId, verifiedGoogleEmail } from "./google-identity";
import { randomUUID } from "node:crypto";
import { NextRequest } from "next/server";
it("Google ID 使用不变 sub 而不是邮箱", () => {
  for (const id of ["123456789012345678901", "Opaque_Sub-123"]) expect(googleId(id)).toBe(id);
  for (const invalid of [null, 123, "", "a@example.invalid", "<script>", "x".repeat(129)])
    expect(googleId(invalid)).toBeNull();
});
it("仅自动保存 Google 权威已验证主邮箱，非托管邮箱仍需自身 OTP", () => {
  expect(verifiedGoogleEmail({ email: " Example@Gmail.com ", email_verified: true })).toBe(
    "example@gmail.com",
  );
  expect(
    verifiedGoogleEmail({
      email: "user@company.example",
      email_verified: true,
      hd: "company.example",
    }),
  ).toBe("user@company.example");
  for (const invalid of [
    null,
    {},
    { email: "user@gmail.com", email_verified: false },
    { email: "user@gmail.com", email_verified: "true" },
    { email: "user@thirdparty.example", email_verified: true },
    { email: "user@thirdparty.example", email_verified: true, hd: "other.example" },
    { email: "bad\r\n@gmail.com", email_verified: true },
  ])
    expect(verifiedGoogleEmail(invalid)).toBeNull();
});
it("实际 Auth.js Google OIDC 生成正确回调及 state/PKCE/nonce，仅基本身份范围", async () => {
  vi.stubEnv("AUTH_SECRET", randomUUID());
  vi.stubEnv("AUTH_TRUST_HOST", "true");
  vi.stubEnv("AUTH_URL", "http://localhost");
  vi.stubEnv("AUTH_GOOGLE_ID", "fixture-google-client");
  vi.stubEnv("AUTH_GOOGLE_SECRET", "fixture-google-secret");
  const metadata = {
    issuer: "https://accounts.google.com",
    authorization_endpoint: "https://accounts.google.com/o/oauth2/v2/auth",
    token_endpoint: "https://oauth2.googleapis.com/token",
    jwks_uri: "https://www.googleapis.com/oauth2/v3/certs",
    userinfo_endpoint: "https://openidconnect.googleapis.com/v1/userinfo",
    response_types_supported: ["code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["RS256"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
    code_challenge_methods_supported: ["S256"],
  };
  const fetchMock = vi.fn(async (info: RequestInfo | URL) => {
    const url = info instanceof Request ? info.url : info.toString();
    if (url !== "https://accounts.google.com/.well-known/openid-configuration")
      throw Error("External request forbidden");
    return new Response(JSON.stringify(metadata), {
      headers: { "content-type": "application/json" },
    });
  });
  vi.stubGlobal("fetch", fetchMock);
  try {
    const { handlers } = await import("@/auth");
    const root = "http://localhost/api/auth/";
    const providers = await (await handlers.GET(new NextRequest(root + "providers"))).json();
    expect(providers.google.callbackUrl).toBe(root + "callback/google");
    const csrf = await handlers.GET(new NextRequest(root + "csrf"));
    const { csrfToken } = await csrf.json();
    const cookie = csrf.headers
      .getSetCookie()
      .map((c) => c.split(";")[0])
      .join("; ");
    const response = await handlers.POST(
      new NextRequest(root + "signin/google", {
        method: "POST",
        headers: { cookie, "Content-Type": "application/x-www-form-urlencoded" },
        body: new URLSearchParams({ csrfToken, callbackUrl: "/account" }),
      }),
    );
    const redirect = new URL(response.headers.get("location")!);
    expect(redirect.origin).toBe("https://accounts.google.com");
    expect(redirect.searchParams.get("redirect_uri")).toBe(root + "callback/google");
    expect(redirect.searchParams.get("scope")).toBe("openid email profile");
    for (const key of ["state", "nonce", "code_challenge"])
      expect(redirect.searchParams.get(key)).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledTimes(1);
  } finally {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
  }
});
