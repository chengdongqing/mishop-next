/** Actual storefront, no user data or external requests. */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN;
if (
  process.env.MISHOP_PRODUCT_SEARCH_FIXTURE !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)
)
  throw Error("Requires isolated search fixture");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking", "--renderer-process-limit=2"],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.route("**/*", (r) =>
  (r
    .request()
    .url()
    .startsWith(origin + "/") &&
    !r.request().url().includes("/_next/image?")) ||
  /^(blob|data):/.test(r.request().url())
    ? r.continue()
    : r.abort(),
);
const page = await context.newPage();
page.setDefaultTimeout(20000);
page.setDefaultNavigationTimeout(90000);
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
const product = (name: string) =>
  page.locator("[data-search-results] > li.shop-card").filter({ hasText: name });
try {
  await page.goto(origin + "/search?q=shouji&categoryId=200");
  await page.locator("[data-search-results] > li.shop-card").first().waitFor({ timeout: 30000 });
  await page.getByRole("button", { name: "综合", exact: true }).waitFor();
  assert.equal(
    await page.getByRole("button", { name: "综合", exact: true }).getAttribute("aria-pressed"),
    "true",
  );
  assert.equal(await product("小米手机 隐藏合成商品").count(), 0);
  const firstPage = page.locator("[data-search-results] > li.shop-card");
  assert.equal(await firstPage.count(), 20);
  await page.goto(origin + "/search?q=shouji&categoryId=200&page=2");
  await firstPage.first().waitFor();
  assert.equal(await firstPage.count(), 7);
  await page.getByRole("button", { name: "价格", exact: true }).click();
  // Preserve the existing price button: first click DESC, second click ASC.
  await page.waitForURL(/orderBy=price_desc/, { timeout: 20000 });
  await page.waitForFunction(() =>
    document
      .querySelector("[data-search-results] > li.shop-card")
      ?.textContent?.includes("小米 15 Ultra"),
  );
  await page.getByRole("button", { name: "价格", exact: true }).click();
  await page.waitForURL(/orderBy=price_asc/, { timeout: 20000 });
  await page.waitForFunction(() =>
    document
      .querySelector("[data-search-results] > li.shop-card")
      ?.textContent?.includes("红米 Note 13 手機"),
  );
  const input = page.getByRole("combobox", { name: "搜索商品", exact: true });
  await input.fill("xiaomii");
  await page.getByRole("listbox", { name: "搜索商品", exact: true }).waitFor();
  await page.getByRole("option").filter({ hasText: "小米" }).first().waitFor();
  await input.fill("zzzxirrelevant");
  await page.waitForFunction(
    () =>
      document
        .querySelector('[role="combobox"][aria-label="搜索商品"]')
        ?.getAttribute("aria-expanded") === "false",
  );
  await input.fill("xiaomii");
  await page.getByRole("listbox", { name: "搜索商品", exact: true }).waitFor();
  await input.press("ArrowDown");
  assert.ok(await input.getAttribute("aria-activedescendant"));
  await input.press("Escape");
  assert.equal(await input.getAttribute("aria-expanded"), "false");
  // New direct searches use the main results from the same engine.
  await page.goto(origin + "/search?q=%E6%89%8B%E6%A9%9F&categoryId=200&onlyAvailable=1");
  await product("小米智能手机").first().waitFor();
  assert.equal(await product("红米 Note 13 手機").count(), 0);
  assert.equal(await page.locator("[data-search-results] > li.shop-card").count(), 14);
  await page.goto(origin + "/search?q=zzzxirrelevant");
  await page.getByText("对应筛选条件下没有找到商品，换个筛选条件吧", { exact: true }).waitFor();
  assert.equal(await page.locator("[data-search-results] > li.shop-card").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS actual storefront relevance, enabled-only, precise stock/price, header Next Action suggestions and accessible keyboard.",
  );
} finally {
  await browser.close();
}
