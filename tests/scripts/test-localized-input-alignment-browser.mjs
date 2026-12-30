import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = process.env.MISHOP_DYNAMIC_TEST_ORIGIN;
if (
  process.env.MISHOP_DYNAMIC_EDITOR_TEST !== "1" ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin ?? "")
)
  throw Error("Isolated fixture only");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
  await page.context().addCookies([
    { name: "locale", value: "zh-CN", url: origin },
    { name: "theme", value: "light", url: origin },
  ]);
  await page.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(origin + "/") || /^(data|blob|about):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  async function assertRow(control, label) {
    await control.waitFor({ timeout: 90000 });
    const result = await control.evaluate((el) => {
      const input = el.querySelector("input.ant-input,textarea.ant-input"),
        select = el.querySelector(".ant-select");
      if (!input || !select) throw Error("Missing localized widget");
      const a = input.getBoundingClientRect(),
        b = select.getBoundingClientRect(),
        multi = input.tagName === "TEXTAREA";
      return {
        multi,
        inputTop: a.top,
        selectTop: b.top,
        inputHeight: a.height,
        selectHeight: b.height,
        inputWidth: a.width,
        selectWidth: b.width,
        delta: Math.abs(a.top - b.top),
        inputMargin: getComputedStyle(input).marginTop,
      };
    });
    console.log(label, JSON.stringify(result));
    assert.ok(result.delta < 1.5, `${label} top mismatch: ${JSON.stringify(result)}`);
    if (!result.multi)
      assert.ok(
        Math.abs(result.inputHeight - result.selectHeight) < 1.5,
        `${label} height mismatch: ${JSON.stringify(result)}`,
      );
    else
      assert.ok(
        result.inputHeight > result.selectHeight,
        "Textarea must keep height and select pinned to top",
      );
    assert.ok(result.inputWidth > 0 && result.selectWidth > 0, "Both fields must remain visible");
  }
  await page.goto(origin + "/admin/products/42", { waitUntil: "domcontentloaded", timeout: 90000 });
  const add = page.getByRole("button", { name: "添加标签" });
  await add.waitFor({ timeout: 90000 });
  if (!(await page.locator("[data-dynamic-tab-row]").count())) await add.click();
  const productName = page
    .locator("[data-localized-text-input]")
    .filter({ has: page.locator('input[aria-label^="商品名称 ·"]') });
  const description = page
    .locator("[data-localized-text-input]")
    .filter({ has: page.locator('textarea[aria-label^="商品简介 ·"]') });
  const tabName = page.locator("[data-dynamic-tab-row] [data-localized-text-input]").first();
  const picker = page.locator("[data-localized-page-language]");
  const field = (row) => row.locator("input.ant-input,textarea.ant-input");
  async function choose(locale) {
    await picker.locator(".ant-select").click();
    await page
      .locator(".ant-select-dropdown:visible .ant-select-item-option")
      .filter({ hasText: locale })
      .click();
  }
  async function assertOnePicker() {
    assert.equal(await page.locator("[data-localized-text-input] .ant-select").count(), 1);
    assert.equal(await productName.locator("[data-localized-page-language]").count(), 1);
    assert.equal(await description.locator(".ant-select").count(), 0);
    assert.equal(await tabName.locator(".ant-select").count(), 0);
  }
  for (const width of [1440, 860]) {
    await page.setViewportSize({ width, height: 900 });
    await assertRow(productName, `product name ${width}`);
    await assertOnePicker();
    const widths = await page
      .locator("[data-dynamic-tab-row]")
      .first()
      .evaluate((row) => ({
        name: row
          .querySelector("[data-localized-text-input] input.ant-input")
          .getBoundingClientRect().width,
        template: row.querySelector(".ant-select").getBoundingClientRect().width,
      }));
    console.log("dynamic tab control widths", width, widths);
    assert.ok(
      widths.name <= 181 && widths.template <= 321 && widths.template > widths.name,
      JSON.stringify(widths),
    );
  }
  assert.equal(await field(productName).inputValue(), "合成测试商品");
  assert.equal(await field(tabName).inputValue(), "概述");
  await choose("English");
  await field(productName).waitFor();
  assert.equal(await field(productName).inputValue(), "");
  assert.equal(await field(tabName).inputValue(), "");
  assert.match(await field(description).getAttribute("aria-label"), /English/);
  await field(productName).fill("English product");
  await field(description).fill("English description");
  await field(tabName).fill("Overview English");
  await page.locator("[data-editor-switch] label").filter({ hasText: "商品规格" }).click();
  await page.getByRole("button", { name: "添加规格", exact: true }).click();
  const skuName = page.locator('input[aria-label^="规格简称 ·"]');
  assert.match(await skuName.getAttribute("aria-label"), /English/);
  await skuName.fill("English SKU");
  await page.locator("[data-editor-switch] label").filter({ hasText: "商品详情" }).click();
  await page
    .locator('[data-editor-panel="presentation"] [data-shop-segmented] label')
    .filter({ hasText: "静态图片" })
    .click();
  await page.getByRole("button", { name: "添加分组" }).click();
  const group = page.locator('input[aria-label^="分组名称 ·"]');
  assert.match(await group.getAttribute("aria-label"), /English/);
  await group.fill("English group");
  await choose("العربية");
  assert.equal(await field(productName).getAttribute("dir"), "rtl");
  assert.equal(await group.getAttribute("dir"), "rtl");
  await field(productName).fill("منتج");
  await choose("简体中文");
  assert.equal(await field(productName).inputValue(), "合成测试商品");
  assert.equal(await group.inputValue(), "商品详情");
  await choose("English");
  assert.equal(await field(productName).inputValue(), "English product");
  assert.equal(await field(description).inputValue(), "English description");
  assert.equal(await group.inputValue(), "English group");
  await page
    .locator('[data-editor-panel="presentation"] [data-shop-segmented] label')
    .filter({ hasText: "动态页面" })
    .click();
  assert.equal(await field(tabName).inputValue(), "Overview English");
  await page.locator("[data-editor-switch] label").filter({ hasText: "商品规格" }).click();
  assert.equal(await skuName.inputValue(), "English SKU");
  await choose("العربية");
  assert.equal(await field(productName).inputValue(), "منتج");
  await page.goto(origin + "/admin/products/new", {
    waitUntil: "domcontentloaded",
    timeout: 90000,
  });
  const generic = page
    .locator("[data-localized-text-input]")
    .filter({ has: page.locator('input[aria-label^="商品名称 ·"]') });
  await generic.waitFor({ timeout: 90000 });
  assert.equal(await page.locator("[data-localized-text-input] .ant-select").count(), 1);
  await assertRow(generic, "new product form name");
  await choose("English");
  assert.match(await field(generic).getAttribute("aria-label"), /English/);
  assert.match(await page.locator("textarea.ant-input").getAttribute("aria-label"), /English/);
  console.log(
    "PASS one adjacent page language selector; all product, SKU, static and dynamic labels switch together with draft preservation and RTL",
  );
} finally {
  await browser.close();
}
