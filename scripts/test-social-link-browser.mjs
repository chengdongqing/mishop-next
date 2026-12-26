import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { decode } from "next-auth/jwt";
const base = process.env.MISHOP_LINK_TEST_ORIGIN;
const token = process.env.MISHOP_LINK_TEST_SESSION;
if (!base || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base) || !token) throw Error("Only isolated test");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
  await ctx.addCookies([
    { name: "authjs.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" },
  ]);
  let outbound;
  await ctx.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin === base || /^(data|blob):/.test(url.protocol)) return route.continue();
    if (url.origin === "https://github.com" && url.pathname === "/login/oauth/authorize") {
      outbound = url;
      return route.fulfill({
        status: 200,
        contentType: "text/html",
        body: "<h1>OAuth fixture authorization intercepted</h1>",
      });
    }
    return route.abort();
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const response = await page.goto(base + "/account", {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  assert.equal(response.status(), 200);
  const row = page.locator("main li").filter({ hasText: "GitHub" });
  // All four channels remain visible with disabled controls when not configured.
  for (const label of [/Google/, /微信|WeChat/, /支付宝|Alipay|支付寶/]) {
    const providerRow = page.locator("main li").filter({ hasText: label });
    assert(await providerRow.getByRole("button").isDisabled());
  }
  // Direct unbind through the authenticated server action. No external OAuth.
  await row.getByRole("button").click();
  await page.getByRole("dialog").locator("form button[type=submit]").click();
  await page.waitForURL((url) => url.searchParams.get("social") === "unbound", { timeout: 30000 });
  assert.equal(page.url(), base + "/account?social=unbound");
  assert.equal(outbound, undefined);
  const renewedCookie = (await ctx.cookies(base)).find((c) => c.name === "authjs.session-token");
  assert(renewedCookie);
  const renewed = await decode({
    token: renewedCookie.value,
    secret: process.env.AUTH_SECRET,
    salt: "authjs.session-token",
  });
  assert.equal(renewed?.sub, "1");
  assert.equal(renewed?.sessionVersion, 2);
  // The original token from another device is no longer accepted.
  const old = await browser.newContext();
  await old.addCookies([
    { name: "authjs.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" },
  ]);
  const stale = await old.newPage();
  await stale.goto(base + "/account", { waitUntil: "domcontentloaded", timeout: 30000 });
  assert(stale.url().includes("/auth/signin"));
  await old.close();
  // Can now bind again through the actual same-page Next Server Action.
  await row.getByRole("button").click();
  const modal = page.getByRole("dialog");
  await modal.waitFor();
  await modal.locator("form button[type=submit]").click();
  await page.waitForURL(
    (url) =>
      url.origin === "https://github.com" ||
      url.searchParams.get("social") === "failed" ||
      url.pathname.includes("/auth/signin"),
    { timeout: 30000 },
  );
  assert(outbound, "Did not reach GitHub authorization fixture");
  assert.equal(outbound.searchParams.get("client_id"), "fixture-client");
  assert(outbound.searchParams.get("state"));
  assert(outbound.searchParams.get("code_challenge"));
  const cookies = await ctx.cookies(base);
  assert(cookies.some((c) => c.name === "mishop-social-link" && c.httpOnly));
  const currentCookie = cookies.find((c) => c.name === "authjs.session-token");
  assert(currentCookie);
  const current = await decode({
    token: currentCookie.value,
    secret: process.env.AUTH_SECRET,
    salt: "authjs.session-token",
  });
  assert.equal(current?.sub, "1");
  assert.equal(current?.sessionVersion, 2);
  assert.deepEqual(errors, []);
  console.log(
    "Browser direct unbind retains current session, revokes old session, then bind -> intercepted authorization: PASS",
  );
} finally {
  await browser.close();
}
