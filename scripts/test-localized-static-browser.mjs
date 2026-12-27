import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = process.env.MISHOP_TEST_ORIGIN;
if (!base || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error("isolated fixture only");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const ctx = await browser.newContext({
    viewport: { width: 390, height: 844 },
    locale: "en",
    colorScheme: "light",
  });
  await ctx.addCookies([
    { name: "locale", value: "en", url: base },
    { name: "theme", value: "dark", url: base },
  ]);
  await ctx.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(base + "/") || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  const page = await ctx.newPage();
  await page.goto(base + "/ar/auth/signin?callback=%2Faccount&error=OAuthCallback");
  await page.locator("html[lang=ar][dir=rtl].dark").waitFor();
  await page.locator('input[name="identifier"]').waitFor();
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 2),
    true,
  );
  const emailLink = page.locator('a[href*="/ar/auth/signin/email?"]');
  await emailLink.locator('xpath=self::*[contains(@href,"callback=")]').waitFor();
  await emailLink.click();
  await page.waitForURL(
    (url) =>
      url.pathname === "/ar/auth/signin/email" && url.searchParams.get("callback") === "/account",
  );
  await page.locator('input[name="verificationCode"]').waitFor();
  console.log("Dark RTL mobile and callback query navigation verified");
  await page.goto(base + "/en/auth/signin?callback=%2Faccount");
  await page.locator('input[name="identifier"]').fill("owner@example.invalid");
  await page.locator('input[name="password"]').fill("FixturePwd12345");
  const agreed = page.locator('input[name="agreed"]');
  await agreed.locator("xpath=following-sibling::span[1]").click();
  assert.equal(await agreed.isChecked(), true);
  await page.locator("form").filter({ has: agreed }).locator('button[type="submit"]').click();
  await page.waitForURL((url) => url.pathname === "/account", { timeout: 30000 });
  assert.equal((await (await ctx.request.get(base + "/api/auth/session")).json()).user.id, "1");
  console.log("Real credential login and return verified");
  await page.goto(base + "/videos?source=preview");
  assert.equal(new URL(page.url()).pathname, "/en/videos");
  assert.equal(new URL(page.url()).searchParams.get("source"), "preview");
  await page.getByRole("heading", { name: "All videos", exact: true }).waitFor();
  await page.goto(base + "/products/ssg-fixture-template");
  assert.equal(new URL(page.url()).pathname, "/en/products/ssg-fixture-template");
  await page.locator('main a[href$="/buy"]').first().waitFor();
  assert.match(await page.title(), /SSG_FIXTURE_TEMPLATE/);
  await page.goto(base + "/en/products/ssg-fixture-template/specs");
  assert.match(await page.title(), /SSG_FIXTURE_TEMPLATE/);
  await page.goto(base + "/en/products/ssg-fixture-ordinary");
  await page.waitForURL("**/en/products/ssg-fixture-ordinary/buy");
  const unavailable = await page.goto(base + "/en/products/ssg-fixture-disabled/specs");
  assert.equal(unavailable.status(), 404);
  await page.goto(base + "/en/products/ssg-fixture-template/reviews");
  await page.getByText("SSG_PUBLIC_REVIEW_FIXTURE", { exact: true }).waitFor();
  assert.equal(await page.getByText("SSG_HIDDEN_REVIEW_FIXTURE", { exact: true }).count(), 0);
  assert.equal(
    await page.locator("main").getByText("owner@example.invalid", { exact: true }).count(),
    0,
  );
  await page.goto(base + "/products/ssg-fixture-template/buy?source=preview");
  assert.equal(new URL(page.url()).pathname, "/en/products/ssg-fixture-template/buy");
  assert.equal(new URL(page.url()).searchParams.get("source"), "preview");
  const add = page.getByRole("button", { name: "Add to cart", exact: true });
  await add.click();
  await page.waitForURL("**/cart/success/**");
  await page.goto(base + "/cart");
  await page
    .locator("[data-cart-product-name]")
    .getByRole("link", { name: /SSG_FIXTURE_TEMPLATE/ })
    .waitFor();
  console.log(
    "Chromium: auth dark RTL/mob, query navigation, real credential login and return, template/spec static pages, normal redirect, disabled 404, real public review filtering, live purchase and authenticated cart passed",
  );
} finally {
  await browser.close();
}
