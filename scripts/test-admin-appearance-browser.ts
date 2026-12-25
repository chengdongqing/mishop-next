/** Actual Next browser smoke; run only against the disposable fixture prepared for this test. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const origin = process.env.MISHOP_ADMIN_APPEARANCE_TEST_ORIGIN;
const browserDependencyPath = process.env.MISHOP_TEST_BROWSER_PACKAGE;
if (
  process.env.MISHOP_ADMIN_APPEARANCE_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !browserDependencyPath
)
  throw Error("Requires disposable loopback appearance fixture");
const requireBrowser = createRequire(browserDependencyPath);
const { chromium } = requireBrowser("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, colorScheme: "dark" });
const errors: string[] = [];
page.on("pageerror", (error: Error) => errors.push(error.message));
await page.route(
  "**/*",
  (route: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) =>
    route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url())
      ? route.continue()
      : route.abort(),
);
const theme = () => page.evaluate(() => document.documentElement.dataset.mishopAdminTheme);
const waitTheme = (mode: string) =>
  page.waitForFunction(
    (value: string) => document.documentElement.dataset.mishopAdminTheme === value,
    mode,
  );
const color = (target: ReturnType<typeof page.locator>, property: string) =>
  target.evaluate(
    (element: Element, prop: string) => getComputedStyle(element).getPropertyValue(prop),
    property,
  );
const trigger = () => page.getByRole("button", { name: "界面主题", exact: true });
const follow = () => page.getByRole("switch", { name: "跟随系统" });
try {
  await page.goto(origin + "/admin");
  await page.getByRole("heading", { name: "主题测试示例" }).waitFor();
  await waitTheme("dark");
  const navActive = page.locator("[data-admin-frame] > aside nav [aria-current=page]");
  assert.equal(await color(navActive, "background-color"), "rgb(55, 41, 30)");
  assert.equal(await color(navActive, "color"), "rgb(255, 180, 125)");

  assert.equal(
    await color(page.locator("[data-admin-layout]"), "background-color"),
    "rgb(23, 25, 29)",
  );
  assert.equal(
    await color(page.locator("[data-admin-header]"), "background-color"),
    "rgb(36, 39, 45)",
  );
  assert.equal(
    await color(page.locator("[data-admin-frame]>aside"), "background-color"),
    "rgb(36, 39, 45)",
  );
  assert.equal(
    await color(page.locator("[data-admin-footer]"), "background-color"),
    "rgb(36, 39, 45)",
  );
  assert.equal(await color(page.getByTestId("surface"), "background-color"), "rgb(36, 39, 45)");
  assert.equal(await color(page.getByTestId("subtle"), "background-color"), "rgb(44, 48, 55)");
  assert.equal(await color(page.getByTestId("muted"), "color"), "rgb(176, 177, 185)");
  assert.equal(await color(page.getByTestId("status"), "color"), "rgb(145, 238, 176)");
  assert.equal(await color(page.getByTestId("primary"), "color"), "rgb(255, 255, 255)");
  await trigger().click();
  assert.equal(await follow().isChecked(), true);
  assert.equal(await page.getByRole("radio", { name: "浅色" }).count(), 0);
  await page.emulateMedia({ colorScheme: "light" });
  await waitTheme("light");
  assert.equal(await color(page.getByTestId("surface"), "background-color"), "rgb(255, 255, 255)");
  await page.emulateMedia({ colorScheme: "dark" });
  await waitTheme("dark");
  await follow().click(); // retain current effective dark
  assert.equal(await page.getByRole("radio", { name: "深色" }).isChecked(), true);
  await page.emulateMedia({ colorScheme: "light" });
  assert.equal(await theme(), "dark");
  await page.getByRole("radio", { name: "浅色" }).click();
  await waitTheme("light");
  await page.getByRole("radio", { name: "深色" }).click();
  await waitTheme("dark");
  await page.keyboard.press("Escape");
  assert.equal(await trigger().getAttribute("aria-expanded"), "false");
  assert.equal(await trigger().evaluate((el: Element) => el === document.activeElement), true);
  await page.reload();
  await waitTheme("dark");
  await page.getByRole("button", { name: "打开弹窗" }).click();
  const dialog = page.getByRole("dialog", { name: "主题弹窗测试" });
  await dialog.waitFor();
  const popupSurface = dialog.locator(":scope > div").first();
  assert.equal(await color(popupSurface, "background-color"), "rgb(36, 39, 45)");
  await dialog.getByRole("button", { name: "关闭" }).click();
  await dialog.waitFor({ state: "hidden" });
  await trigger().click();
  assert.equal(await follow().isChecked(), false);
  await follow().click();
  await waitTheme("light");
  assert.equal(await page.getByRole("radio", { name: "深色" }).count(), 0);
  await page.keyboard.press("Escape");
  await page.emulateMedia({ colorScheme: "dark" });
  await waitTheme("dark");
  // Actual client transition to an ordinary non-admin route; the shared preference remains effective.
  await page.getByRole("link", { name: "测试商城" }).click();
  await page.waitForURL("**/appearance-shop-fixture");
  await page.waitForFunction(
    () => !document.documentElement.hasAttribute("data-mishop-admin-theme"),
  );
  assert.equal(
    await color(page.getByTestId("storefront-surface"), "background-color"),
    "rgb(20, 20, 20)",
  );
  assert.equal(
    (await page.context().cookies()).some((cookie: { name: string }) => cookie.name === "theme"),
    true,
  );
  await page.getByRole("link", { name: "返回后台" }).click();
  await waitTheme("dark");
  // Real sign-in page for admin callback, without submitting credentials.
  await page.goto(origin + "/auth/signin?callback=%2Fadmin");
  await trigger().waitFor();
  await waitTheme("dark");
  assert.equal(await color(page.locator("#auth-main"), "background-color"), "rgb(36, 39, 45)");
  await trigger().click();
  await follow().click();
  await page.getByRole("radio", { name: "浅色" }).click();
  await waitTheme("light");
  await page.goto(origin + "/auth/signin?callback=%2Fcart");
  await page.waitForFunction(
    () => !document.documentElement.hasAttribute("data-mishop-admin-theme"),
  );
  assert.equal(await trigger().count(), 1);
  assert.deepEqual(errors, []);
  console.log(
    "PASS actual admin shell, card/table/status/popup, default system, live OS, retained/manual,reload, keyboard, route isolation and real admin-targeted login",
  );
} finally {
  await browser.close();
}
