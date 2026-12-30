/** Read-only four-locale storefront check in the synthetic isolated host. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN,
  pkg = process.env.MISHOP_TEST_BROWSER_PACKAGE,
  token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN;
if (
  process.env.MISHOP_STOREFRONT_LOCALE_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !pkg ||
  !token
)
  throw Error("Use isolated local synthetic host only");
const { chromium } = createRequire(pkg)("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  colorScheme: "light",
});
await ctx.addCookies([
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
const page = await ctx.newPage();
const errors: string[] = [];
page.on("pageerror", (e: Error) => errors.push(e.message));
await page.route(
  "**/*",
  (r: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) =>
    (r.request().url().startsWith(origin) && !r.request().url().includes("/_next/image?")) ||
    /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
);
const trigger = () => page.locator('[data-header-setting="language"]');
async function select(label: string, locale: string, dir: string) {
  await trigger().click();
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.waitForFunction((v: string) => document.documentElement.lang === v, locale, {
    timeout: 30000,
  });
  assert.equal(await page.locator(".storefront:not([data-admin-layout])").getAttribute("dir"), dir);
  assert.equal(await page.locator("html").getAttribute("dir"), dir);
  assert.equal(await trigger().textContent(), "");
}
try {
  await page.goto(origin + "/");
  await trigger().waitFor({ timeout: 60000 });
  assert.equal(await trigger().evaluate((e: Element) => getComputedStyle(e).cursor), "pointer");
  await trigger().hover();
  assert.equal(await trigger().getAttribute("aria-expanded"), "false");
  assert.equal(await trigger().count(), 1);
  assert.equal(await trigger().locator("svg").count(), 1);
  await trigger().click();
  const en = page.getByRole("button", { name: "English", exact: true });
  await en.waitFor();
  await page.locator(".mishop-header-settings-popover .ant-popover-container").waitFor();
  assert.equal(await en.evaluate((e: Element) => getComputedStyle(e).cursor), "pointer");
  assert.equal(
    await page.locator('[data-locale-option][aria-pressed="true"]').textContent(),
    "简体中文",
  );
  await page.keyboard.press("Escape");
  assert.equal(await trigger().getAttribute("aria-expanded"), "false");
  assert.equal(await trigger().evaluate((e: Element) => document.activeElement === e), true);
  await trigger().click();
  await en.waitFor();
  await page.mouse.click(10, 300);
  await page.waitForFunction(
    () =>
      document.querySelector('[data-header-setting="language"]')?.getAttribute("aria-expanded") ===
      "false",
  );
  await select("English", "en", "ltr");
  await page.getByRole("search", { name: "Search store products" }).waitFor();
  await page.goto(origin + "/search");
  await page.getByText("In stock only", { exact: true }).waitFor();
  await page.goto(origin + "/cart");
  await page.getByText("My cart", { exact: true }).waitFor();
  await select("العربية", "ar", "rtl");
  await page.getByText("سلتي", { exact: true }).waitFor();
  await page.reload();
  assert.equal(await page.locator("html").getAttribute("lang"), "ar");
  await page.goto(origin + "/");
  await select("繁體中文", "zh-TW", "ltr");
  await page.getByRole("search", { name: "商城商品搜尋" }).waitFor();
  await select("简体中文", "zh-CN", "ltr");
  await page.getByRole("search", { name: "商城商品搜索" }).waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS four storefront locale changes, persisted cookie/RTL, icon-only click Popover, selected state, Escape and outside dismissal, localized search/cart, no page errors",
  );
} finally {
  await browser.close();
}
