/** Read-only storefront theme regression on a disposable local fixture. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN;
const token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN;
const browserPackage = process.env.MISHOP_TEST_BROWSER_PACKAGE;
if (
  process.env.MISHOP_STOREFRONT_THEME_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !token ||
  !browserPackage
)
  throw Error("Requires isolated storefront theme fixture");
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
const page = await context.newPage();
const errors: string[] = [];
const visual = process.env.MISHOP_STOREFRONT_VISUAL_TEST === "1";
const polish = process.env.MISHOP_STOREFRONT_POLISH_TEST === "1";
page.on("pageerror", (e: Error) => errors.push(e.message));
await page.route(
  "**/*",
  (r: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) =>
    (r.request().url().startsWith(origin) && !r.request().url().includes("/_next/image?")) ||
    /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
);
const switcher = () => page.getByRole("button", { name: "界面主题", exact: true });
const follow = () => page.getByRole("switch", { name: "跟随系统" });
const color = (selector: string, property: string) =>
  page
    .locator(selector)
    .first()
    .evaluate((e: Element, p: string) => getComputedStyle(e).getPropertyValue(p), property);
async function waitPreference(value: string) {
  for (let n = 0; n < 100; n++) {
    if (
      (await context.cookies()).some(
        (c: { name: string; value: string }) => c.name === "theme" && c.value === value,
      )
    )
      return;
    await new Promise((resolve) => setTimeout(resolve, 50));
  }
  throw Error("Theme preference cookie did not settle: " + value);
}
async function assertMode(dark: boolean) {
  await page.waitForFunction(
    (v: boolean) => document.documentElement.classList.contains("dark") === v,
    dark,
  );
  assert.equal(
    await color(".storefront:not([data-admin-layout])", "background-color"),
    dark ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)",
  );
  assert.equal(
    await color(".storefront:not([data-admin-layout])", "color"),
    dark ? "rgb(241, 241, 241)" : "rgb(51, 51, 51)",
  );
}
try {
  await page.goto(origin + "/");
  await switcher().waitFor({ timeout: 60000 });
  await assertMode(true);
  if (polish) {
    const home = page.getByRole("button", { name: "合成热门", exact: true });
    await home.waitFor({ timeout: 60000 });
    assert.equal(await home.getAttribute("aria-pressed"), "true");
    assert.equal(await home.evaluate((e: Element) => getComputedStyle(e).borderRadius), "8px");
    await page.getByRole("button", { name: "合成新品", exact: true }).click();
    assert.equal(await home.getAttribute("aria-pressed"), "false");
    console.log("PASS modern home secondary tabs, unchanged hero controls");
  }
  assert.equal(await switcher().count(), 1);
  // Language retains its own existing hover disclosure; the new theme trigger
  // is its adjacent sibling in the same left navigation list.
  assert.equal(
    await switcher().evaluate((button: Element) => {
      const item = button.closest("li");
      return !!item?.previousElementSibling?.querySelector('[data-header-setting="language"]');
    }),
    true,
  );
  await switcher().hover();
  assert.equal(await switcher().getAttribute("aria-expanded"), "false");
  await switcher().click();
  await page.locator(".mishop-header-settings-popover .ant-popover-container").waitFor();
  assert.equal(
    await color(".mishop-header-settings-popover .ant-popover-container", "background-color"),
    "rgb(20, 20, 20)",
  );
  assert.equal(await follow().isChecked(), true);
  await follow().click();
  await waitPreference("dark");
  await page.getByRole("radio", { name: "浅色" }).click();
  await assertMode(false);
  await waitPreference("light");
  await page.keyboard.press("Escape");
  assert.equal(await switcher().getAttribute("aria-expanded"), "false");
  assert.equal(await switcher().evaluate((e: Element) => document.activeElement === e), true);
  await page.reload();
  await switcher().waitFor();
  await assertMode(false);
  await switcher().click();
  await page.getByRole("radio", { name: "深色" }).click();
  await assertMode(true);
  await waitPreference("dark");
  await page.keyboard.press("Escape");
  for (const [path, expected] of [
    ["/search", "合成普通商品"],
    ["/products/ordinary-fixture/buy", "合成普通商品"],
    ["/cart", "我的购物车"],
    ["/cart/checkout", "确认订单"],
  ]) {
    await page.goto(origin + path);
    await page.getByText(expected, { exact: true }).first().waitFor({ timeout: 60000 });
    await switcher().waitFor();
    await assertMode(true);
    const image = page.locator("[data-shop-media-surface]").first();
    if (await image.count())
      assert.equal(
        await image.evaluate((e: Element) => getComputedStyle(e).backgroundColor),
        "rgb(255, 255, 255)",
      );
    if (polish) {
      if (path === "/search") {
        const card = page.locator(".shop-card").first();
        await card.waitFor();
        assert.equal(await card.evaluate((e: Element) => getComputedStyle(e).borderRadius), "12px");
        assert.equal(await card.evaluate((e: Element) => getComputedStyle(e).textAlign), "start");
      }
      if (path.includes("/buy")) {
        const next = page.getByRole("button", { name: "下一页", exact: true });
        await next.waitFor();
        assert.equal(await next.evaluate((e: Element) => getComputedStyle(e).width), "44px");
        assert.equal(await next.locator("svg").count(), 1);
        assert.equal(
          await next.evaluate((e: Element) => getComputedStyle(e).backgroundImage),
          "none",
        );
        await next.click();
        await page.locator('button[aria-label="查看图片 2"][aria-pressed="true"]').waitFor();
      }
      if (path === "/cart/checkout") {
        const img = page.locator("section li img[data-shop-media-surface]").first();
        await img.waitFor();
        assert.equal(await img.evaluate((e: Element) => getComputedStyle(e).width), "64px");
      }
    }
    if (visual) {
      const card =
        path === "/search"
          ? page.locator(".shop-card").first()
          : page.locator(".shop-panel").first();
      await card.waitFor();
      assert.equal(await card.evaluate((e: Element) => getComputedStyle(e).borderRadius), "12px");
      if (path === "/cart") assert.ok(await page.locator(".shop-panel table").count());
      if (path === "/cart/checkout") {
        const add = page.getByRole("button", { name: "添加新地址", exact: true });
        await add.click();
        const dialog = page.getByRole("dialog", { name: /添加收货地址/ });
        await dialog.waitFor();
        await dialog.getByRole("textbox", { name: "姓名", exact: true }).waitFor();
        assert.ok(await page.locator(".ant-modal-container").count());
        assert.equal(
          await page
            .locator(".ant-modal-container")
            .evaluate((e: Element) => getComputedStyle(e).backgroundColor),
          "rgb(20, 20, 20)",
        );
        await page.keyboard.press("Escape");
        await dialog.waitFor({ state: "hidden" });
        assert.equal(await add.evaluate((e: Element) => document.activeElement === e), true);
      }
    }
    console.log("PASS actual customer route", path);
  }
  if (polish) {
    await page.goto(origin + "/user/favorites");
    const favorite = page.getByRole("button", { name: "删除", exact: true }).first();
    await favorite.waitFor({ timeout: 60000 });
    assert.equal(await favorite.evaluate((e: Element) => getComputedStyle(e).opacity), "1");
    assert.equal(await color(".shop-card", "border-radius"), "12px");
    await page.goto(origin + "/orders");
    await page.locator("nav a[aria-current=page]").waitFor({ timeout: 60000 });
    assert.equal(await page.locator("nav a[aria-current=page]").count(), 1);
    console.log("PASS personal favorites and orders navigation (read-only)");
    await context.addCookies([{ name: "locale", value: "ar", url: origin }]);
    await page.goto(origin + "/products/ordinary-fixture/buy");
    await page.waitForFunction(() => document.documentElement.dir === "rtl");
    const next = page.getByRole("button", { name: "التالي", exact: true });
    await next.waitFor();
    assert.equal(await next.evaluate((e: Element) => getComputedStyle(e).left), "12px");
    await context.addCookies([{ name: "locale", value: "zh-CN", url: origin }]);
    await page.goto(origin + "/");
    await switcher().waitFor();
    console.log("PASS RTL logical gallery arrow");
  }
  await switcher().click();
  await follow().click();
  await waitPreference("system");
  await page.emulateMedia({ colorScheme: "light" });
  await assertMode(false);
  await page.emulateMedia({ colorScheme: "dark" });
  await assertMode(true);
  if (visual) {
    await context.addCookies([
      { name: "locale", value: "ar", url: origin },
      { name: "theme", value: "dark", url: origin },
    ]);
    await page.goto(origin + "/cart/checkout");
    await page.waitForFunction(() => document.documentElement.dir === "rtl");
    await assertMode(true);
    const add = page.getByRole("button", { name: "إضافة عنوان جديد", exact: true });
    await add.click();
    const dialog = page.getByRole("dialog", { name: /إضافة عنوان شحن/ });
    await dialog.waitFor();
    await dialog.getByRole("textbox", { name: "الاسم", exact: true }).waitFor();
    assert.ok(await page.locator(".ant-modal-wrap-rtl").count());
    await dialog.getByRole("button", { name: "إلغاء", exact: true }).click();
    await dialog.waitFor({ state: "hidden" });
    console.log(
      "PASS storefront card geometry and native AntD address form: dark/RTL, localized fields, Escape/cancel, focus restored, no writes",
    );
  }
  const anonymous = await browser.newContext({ colorScheme: "dark" });
  await anonymous.addCookies([{ name: "theme", value: "dark", url: origin }]);
  const login = await anonymous.newPage();
  await login.goto(origin + "/auth/signin?callback=%2Fcart");
  await login.getByRole("button", { name: "界面主题", exact: true }).waitFor({ timeout: 60000 });
  assert.equal(
    await login.locator("html").evaluate((e: Element) => e.classList.contains("dark")),
    true,
  );
  await anonymous.close();
  assert.deepEqual(errors, []);
  console.log(
    "PASS shared cookie, system changes, light/dark persistence, storefront route colors and fixed artwork media, buyer login control",
  );
} finally {
  await browser.close();
}
