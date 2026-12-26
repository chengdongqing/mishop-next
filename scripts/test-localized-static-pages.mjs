import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const origin = process.env.MISHOP_TEST_ORIGIN;
if (!origin || !/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(origin))
  throw Error("Isolated production loopback origin required");
const manifest = JSON.parse(
  await readFile(new URL("../.next/prerender-manifest.json", import.meta.url), "utf8"),
);
const locales = ["zh-CN", "zh-TW", "en", "ar"];
const routes = [
  ["/auth/signin", ["identifier", "password", "agreed"]],
  ["/auth/signin/email", ["email", "verificationCode", "agreed"]],
  ["/auth/signup", ["email", "verificationCode", "password", "agreed"]],
  ["/auth/reset-password", ["identifier", "verificationCode", "password", "confirmPassword"]],
];
for (const locale of locales) {
  for (const [suffix, fields] of routes) {
    const path = "/" + locale + suffix;
    assert.equal(
      manifest.routes[path]?.initialRevalidateSeconds,
      false,
      path + " must be true SSG",
    );
    const res = await fetch(origin + path + "?callback=%2Fadmin&error=OAuthCallback", {
      headers: { Cookie: "locale=en; theme=dark" },
    });
    assert.equal(res.status, 200, path);
    const html = await res.text();
    assert(new RegExp('<html[^>]+lang="' + locale + '"').test(html), path + " wrong locale");
    assert(
      new RegExp('dir="' + (locale === "ar" ? "rtl" : "ltr") + '"').test(html),
      path + " wrong direction",
    );
    assert(/<form[\s>]/.test(html), path + " form missing from static HTML");
    for (const field of fields)
      assert(
        new RegExp('<input[^>]+name="' + field + '"').test(html),
        path + " missing SSR " + field,
      );
    assert(/document\.cookie/.test(html), path + " missing theme bootstrap");
  }
}
for (const suffix of [
  "/auth/signin",
  "/auth/signin/phone",
  "/auth/signup",
  "/auth/reset-password",
]) {
  const res = await fetch(origin + suffix + "?callback=%2Fadmin&error=OAuthCallback", {
    redirect: "manual",
    headers: { Cookie: "locale=ar" },
  });
  assert.equal(res.status, 307);
  assert.equal(res.headers.get("cache-control"), "private, no-store");
  const target = new URL(res.headers.get("location"), origin);
  assert.equal(target.pathname, "/ar" + suffix.replace(/\/signin\/phone$/, "/signin/email"));
  assert.equal(target.searchParams.get("callback"), "/admin");
  assert.equal(target.searchParams.get("error"), "OAuthCallback");
}
for (const route of Object.keys(manifest.routes).filter((path) =>
  /\/products\/[^/]+(?:\/(?:buy|specs|reviews))?$/.test(path),
)) {
  const expected = route.endsWith("/buy") ? 300 : false;
  assert.equal(
    manifest.routes[route]?.initialRevalidateSeconds,
    expected,
    route + " wrong revalidation policy",
  );
}
console.log(
  "20 locale auth SSG HTML pages, 4 legacy redirects and public product cache manifest verified",
);
