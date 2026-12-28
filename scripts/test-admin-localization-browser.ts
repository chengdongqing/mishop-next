/** Real shared locale/theme UI in an isolated, synthetic signed-in host. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN,
  token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN,
  browserPackage = process.env.MISHOP_TEST_BROWSER_PACKAGE;
if (!origin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || !token || !browserPackage)
  throw Error("Require isolated native fixture");
const { chromium } = createRequire(browserPackage)("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  colorScheme: "dark",
});
await context.addCookies([
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
const page = await context.newPage(),
  errors: string[] = [];
page.on("pageerror", (e: Error) => errors.push(e.message));
await page.route(
  "**/*",
  (r: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) =>
    r.request().url().startsWith(origin) || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
);
async function switchLocale(currentName: string, label: string, value: string) {
  const p = page.getByRole("button", { name: currentName, exact: true });
  await p.waitFor({ timeout: 30000 });
  assert.equal(await p.count(), 1);
  assert.equal(await p.textContent(), "");
  await p.hover();
  assert.equal(await p.getAttribute("aria-expanded"), "false");
  await p.click();
  await page.locator(".mishop-header-settings-popover .ant-popover-container").waitFor();
  await page.getByRole("button", { name: label, exact: true }).click();
  await page.waitForFunction((locale: string) => document.documentElement.lang === locale, value, {
    timeout: 30000,
  });
}
try {
  await page.goto(origin + "/admin/customization/artworks");
  await page.getByRole("heading", { name: "设计库", exact: true }).waitFor({ timeout: 45000 });
  assert.equal(await page.locator("html").getAttribute("data-theme"), "system");
  await page.waitForFunction(() => document.documentElement.dataset.mishopAdminTheme === "dark");
  await switchLocale("界面语言", "English", "en");
  await page.getByRole("heading", { name: "Artworks", exact: true }).waitFor({ timeout: 30000 });
  const ltr = await page.locator("[data-admin-frame] > aside").boundingBox();
  await switchLocale("Language", "العربية", "ar");
  await page
    .getByRole("heading", { name: "مكتبة التصاميم", exact: true })
    .waitFor({ timeout: 30000 });
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  assert.equal(await page.locator("[data-admin-layout]").getAttribute("dir"), "rtl");
  const rtl = await page.locator("[data-admin-frame] > aside").boundingBox();
  assert.ok(ltr && rtl && rtl.x > ltr.x + 300, "sidebar mirrored to right");
  await switchLocale("اللغة", "繁體中文", "zh-TW");
  await page.getByRole("heading", { name: "設計庫", exact: true }).waitFor({ timeout: 30000 });
  await switchLocale("介面語言", "简体中文", "zh-CN");
  await page.getByRole("heading", { name: "设计库", exact: true }).waitFor();
  const theme = page.getByRole("button", { name: "界面主题", exact: true });
  await theme.click();
  const sys = page.getByRole("switch", { name: "跟随系统", exact: true });
  await sys.uncheck();
  await page.getByRole("radio", { name: "浅色", exact: true }).check();
  await page.waitForFunction(
    () =>
      document.documentElement.dataset.theme === "light" &&
      document.documentElement.dataset.mishopAdminTheme === "light",
  );
  const panel = page.locator(".mishop-header-settings-popover:visible").first();
  if (await panel.isVisible()) {
    const opts = panel.locator("label:has(input[value=light]), label:has(input[value=dark])");
    const a = await opts.nth(0).boundingBox(),
      b = await opts.nth(1).boundingBox();
    assert.ok(a && b && Math.abs(a.y - b.y) < 2, "POD horizontal segmented options");
  }
  await page.reload();
  await page.waitForFunction(
    () =>
      document.documentElement.dataset.theme === "light" &&
      document.documentElement.dataset.mishopAdminTheme === "light",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PASS four real locale switches, RTL admin sidebar mirror, shared default system + manual theme persistence, no page errors",
  );
} finally {
  await browser.close();
}
