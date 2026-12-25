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
  throw Error("Requires isolated catalog fixture");
const { chromium } = createRequire(browserPackage)("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const page = await browser.newPage({ viewport: { width: 1440, height: 950 }, colorScheme: "dark" });
const errors: string[] = [];
page.on("pageerror", (e: Error) => errors.push(e.message));
await page.route(
  "**/*",
  (r: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) =>
    r.request().url().startsWith(origin) || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
);
const grid = () => page.getByRole("button", { name: "网格模式", exact: true });
const list = () => page.getByRole("button", { name: "列表模式", exact: true });
const card = (name: string) => page.getByRole("article", { name, exact: true });
try {
  await page.goto(origin + "/admin/products");
  await page.getByRole("heading", { name: "商品管理", exact: true }).waitFor({ timeout: 45000 });
  assert.equal(await list().getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("[data-catalog-view=list] table").count(), 1);
  assert.equal(
    await page.getByRole("link", { name: "导入商品", exact: true }).getAttribute("href"),
    "/admin/products/import",
  );
  await grid().click();
  assert.equal(await grid().getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("[data-catalog-view] table").count(), 0);
  const alpha = card("Alpha 测试商品");
  await alpha.waitFor();
  assert.ok((await alpha.textContent()).includes("¥19.90"));
  assert.ok((await alpha.textContent()).includes("3 件"));
  assert.ok((await alpha.textContent()).includes("已上架"));
  assert.equal(
    await alpha.getByRole("link", { name: "资料与规格" }).getAttribute("href"),
    "/admin/products/1",
  );
  assert.equal(
    await alpha.getByRole("link", { name: "前台预览" }).getAttribute("href"),
    "/products/1/buy",
  );
  assert.equal(await alpha.getByRole("button", { name: "下架Alpha 测试商品" }).count(), 1);
  assert.equal(await card("Beta 测试商品").getByRole("link", { name: "核对并上架" }).count(), 1);
  const surface = alpha.locator("[data-product-image-surface]");
  assert.equal(
    await surface.evaluate((el: Element) => getComputedStyle(el).backgroundColor),
    "rgb(255, 255, 255)",
  );
  const bounds = await surface.boundingBox();
  assert.ok(bounds && Math.abs(bounds.width / bounds.height - 4 / 3) < 0.03);
  await page.reload();
  await grid().waitFor();
  await page.waitForFunction(
    () =>
      document.querySelector("[data-catalog-view]")?.getAttribute("data-catalog-view") === "grid",
  );
  await page.getByRole("link", { name: "起售价，降序排列", exact: true }).click();
  await page.waitForURL(/sort=price/);
  assert.equal(await grid().getAttribute("aria-pressed"), "true");
  await page
    .getByRole("navigation", { name: "商品筛选" })
    .getByRole("link", { name: "已下架", exact: true })
    .click();
  await page.waitForURL(/filter=unpublished/);
  await card("Beta 测试商品").waitFor();
  assert.equal(await card("Alpha 测试商品").count(), 0);
  const search = page.getByRole("textbox", { name: "搜索商品名称、编号或访问标识" });
  await search.fill("not-matching");
  await page.getByRole("button", { name: "搜索", exact: true }).click();
  await page.getByText("未找到符合条件的商品", { exact: true }).waitFor();
  await page.getByRole("button", { name: "重置", exact: true }).click();
  await card("Alpha 测试商品").waitFor();
  await page.getByRole("button", { name: "2", exact: true }).click();
  await page.waitForURL(/page=2/);
  await card("Gamma 测试商品").waitFor();
  assert.equal(await grid().getAttribute("aria-pressed"), "true");
  await list().click();
  assert.equal(await list().getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("[data-catalog-view=list] table").count(), 1);
  await page.reload();
  await page.locator("[data-catalog-view=list] table").waitFor();
  assert.deepEqual(errors, []);
  console.log(
    "PASS real catalog list default, grid persistence, actions, white image surface, sort, filter, search, empty, reset, pagination and list restore",
  );
} finally {
  await browser.close();
}
