import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const origin = process.env.MISHOP_TEST_ORIGIN;
if (!origin || !/^http:\/\/127\.0\.0\.1:\d{2,5}$/.test(origin))
  throw Error("Isolated production loopback origin required");
const manifest = JSON.parse(
  await readFile(new URL("../../.next/prerender-manifest.json", import.meta.url), "utf8"),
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
for (const [path, entry] of Object.entries(manifest.routes)) {
  if (/^\/(zh-CN|zh-TW|en|ar)(?:$|\/(?:category|products|videos|legal)(?:\/|$))/.test(path)) {
    assert.equal(entry.initialRevalidateSeconds, false, path + " must not have a time-based TTL");
  }
}
const catalogRoutes = [
  ["/videos", false],
  ["/products/ssg-fixture-template", false],
  ["/products/ssg-fixture-template/buy", false],
  ["/products/ssg-fixture-template/specs", false],
  ["/products/ssg-fixture-template/reviews", false],
];
for (const [path, revalidate] of catalogRoutes) {
  assert.equal(manifest.routes[path], undefined, path + " must have no legacy static entry");
  for (const locale of locales) {
    const localized = "/" + locale + path;
    assert.equal(manifest.routes[localized]?.initialRevalidateSeconds, revalidate, localized);
    const redirect = await fetch(origin + path + "?sku=42&source=preview", {
      method: "HEAD",
      redirect: "manual",
      headers: { Cookie: "locale=" + locale, "Accept-Language": "fr,en;q=0.7" },
    });
    assert.equal(redirect.status, 307, path);
    assert.equal(redirect.headers.get("cache-control"), "private, no-store");
    assert.equal(
      new URL(redirect.headers.get("location"), origin).pathname +
        new URL(redirect.headers.get("location"), origin).search,
      localized + "?sku=42&source=preview",
    );
    const res = await fetch(origin + localized, { headers: { Cookie: "locale=en" } });
    assert.equal(res.status, 200, localized);
    const html = await res.text();
    assert(html.includes('lang="' + locale + '"'), localized + " wrong locale");
    assert(html.includes('rel="canonical"'), localized + " missing canonical");
    assert(html.includes('hrefLang="ar"') || html.includes('hreflang="ar"'));
    assert(!html.includes("owner@example.invalid"), localized + " leaked account data");
  }
}
const negotiated = await fetch(origin + "/videos?source=preview", {
  redirect: "manual",
  headers: { "Accept-Language": "ar-EG, en;q=0.8" },
});
assert.equal(negotiated.status, 307);
assert.equal(new URL(negotiated.headers.get("location"), origin).pathname, "/ar/videos");
assert.equal((await fetch(origin + "/products/missing/buy")).status, 404);

console.log(
  "Locale auth SSG, static catalog and videos, legacy redirects, and cache policies verified",
);
