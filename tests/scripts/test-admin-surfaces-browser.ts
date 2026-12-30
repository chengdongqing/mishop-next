/** Browser regression for actual admin pages, with data mocked only in isolated checkout. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const origin = process.env.MISHOP_ADMIN_APPEARANCE_TEST_ORIGIN;
const browserPackage = process.env.MISHOP_TEST_BROWSER_PACKAGE;
if (
  process.env.MISHOP_ADMIN_APPEARANCE_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !browserPackage
)
  throw Error("Requires disposable appearance fixture");
const { chromium } = createRequire(browserPackage)("playwright-core");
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
    route.request().url().startsWith(origin) || /^(blob|data):/.test(route.request().url())
      ? route.continue()
      : route.abort(),
);
const computed = (locator: ReturnType<typeof page.locator>, property: string) =>
  locator.evaluate((el: Element, p: string) => getComputedStyle(el).getPropertyValue(p), property);
function luminance(value: string) {
  const [r, g, b] = (value.match(/[0-9.]+/g) ?? [])
    .slice(0, 3)
    .map(Number)
    .map((v) => v / 255)
    .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
function contrast(a: string, b: string) {
  const [high, low] = [luminance(a), luminance(b)].sort((a, b) => b - a);
  return (high + 0.05) / (low + 0.05);
}
async function expectTheme(mode: string) {
  await page.waitForFunction(
    (value: string) => document.documentElement.dataset.mishopAdminTheme === value,
    mode,
  );
}
try {
  for (const [path, title] of [
    ["/admin", "运营总览"],
    ["/admin/home", "首页管理"],
    ["/admin/orders", "订单管理"],
  ] as const) {
    await page.goto(origin + path);
    await page.getByRole("heading", { name: title, exact: true }).waitFor({ timeout: 45000 });
    await expectTheme("dark");
    const hero = page.locator(".admin-page-hero").first();
    const gradient = await computed(hero, "background-image");
    assert.ok(
      gradient.includes("rgb(36, 39, 45)") && gradient.includes("rgb(50, 41, 31)"),
      path + " " + gradient,
    );
    assert.equal(await computed(hero, "border-top-color"), "rgb(89, 67, 48)");
    assert.ok(contrast(await computed(hero, "color"), "rgb(50, 41, 31)") >= 4.5);
    if (path === "/admin") {
      const metric = page.locator(".admin-metric-highlight");
      const metricGradient = await computed(metric, "background-image");
      assert.ok(
        metricGradient.includes("rgb(55, 41, 30)") && metricGradient.includes("rgb(36, 39, 45)"),
        metricGradient,
      );
    }
    await page.emulateMedia({ colorScheme: "light" });
    await expectTheme("light");
    const light = await computed(hero, "background-image");
    assert.ok(light.includes("rgb(255, 255, 255)") && light.includes("rgb(255, 247, 237)"), light);
    await page.emulateMedia({ colorScheme: "dark" });
    await expectTheme("dark");
    console.log("PASS actual page gradient", path, gradient);
  }
  await page.goto(origin + "/admin/products/1");
  await page
    .getByRole("heading", { name: "商品资料与规格", exact: true })
    .waitFor({ timeout: 45000 });
  await expectTheme("dark");
  const editor = page.locator("form[class*=editor]");
  const sections = editor.locator("section");
  assert.ok((await sections.count()) >= 2);
  for (const section of await sections.all()) {
    assert.equal(await computed(section, "background-color"), "rgb(36, 39, 45)");
    assert.equal(await computed(section, "border-top-color"), "rgb(67, 72, 81)");
    assert.ok(
      contrast(await computed(section, "color"), await computed(section, "background-color")) >=
        4.5,
    );
  }
  const input = editor.getByRole("textbox", { name: "商品名称" });
  assert.equal(await computed(input, "background-color"), "rgb(36, 39, 45)");
  assert.ok(
    contrast(await computed(input, "color"), await computed(input, "background-color")) >= 4.5,
  );
  await page.emulateMedia({ colorScheme: "light" });
  await expectTheme("light");
  for (const section of await sections.all())
    assert.equal(await computed(section, "background-color"), "rgb(255, 255, 255)");
  assert.equal(await input.inputValue(), "主题测试商品");
  assert.deepEqual(errors, []);
  console.log("PASS actual product detail cards, fields, readonly-safe palette, light restore");
} finally {
  await browser.close();
}
