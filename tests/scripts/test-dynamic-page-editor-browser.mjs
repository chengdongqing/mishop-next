import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = process.env.MISHOP_DYNAMIC_TEST_ORIGIN;
if (
  process.env.MISHOP_DYNAMIC_EDITOR_TEST !== "1" ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin || "")
)
  throw Error("Require isolated fixture");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const libraryUrl = origin + "/admin/products/dynamic-details";
try {
  for (const theme of ["light", "dark"]) {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 950 },
      locale: "zh-CN",
      colorScheme: theme,
    });
    const page = await context.newPage();
    await context.addCookies([
      { name: "theme", value: theme, url: origin },
      { name: "locale", value: "zh-CN", url: origin },
    ]);
    await page.route("**/*", (r) =>
      r
        .request()
        .url()
        .startsWith(origin + "/") || /^(data|blob|about):/.test(r.request().url())
        ? r.continue()
        : r.abort(),
    );
    await page.addInitScript(() =>
      localStorage.setItem("artworks_view_mode", JSON.stringify("list")),
    );
    await page.goto(libraryUrl);
    const library = page.locator("[data-dynamic-page-library]");
    await library.locator(".ant-empty").waitFor({ timeout: 30000 });
    assert.equal(await library.locator("[data-admin-view-switch]").count(), 0);
    assert((await library.locator(".ant-empty").textContent()).includes("暂无数据"));
    const emptyStyle = async () =>
      page
        .locator(".ant-empty")
        .locator("..")
        .evaluate((el) => {
          const s = getComputedStyle(el);
          return {
            minHeight: s.minHeight,
            borderStyle: s.borderStyle,
            borderRadius: s.borderRadius,
            backgroundColor: s.backgroundColor,
          };
        });
    const dynamicEmpty = await emptyStyle();
    assert.equal(dynamicEmpty.minHeight, "320px");
    await page.goto(origin + "/admin/customization/artworks");
    const designCard = page
      .locator("article[data-admin-collection-card]")
      .filter({ hasText: "合成设计" });
    await designCard.waitFor({ timeout: 30000 });
    const rowStyle = (card) =>
      card.evaluate((el) => {
        const s = getComputedStyle(el);
        return {
          display: s.display,
          gap: s.gap,
          padding: s.padding,
          borderRadius: s.borderRadius,
          borderColor: s.borderColor,
          backgroundColor: s.backgroundColor,
        };
      });
    const designStyle = await rowStyle(designCard);
    const search = page.locator("[data-admin-collection-toolbar] input[type=text]");
    await search.fill("__empty__");
    await search.press("Enter");
    await page.locator(".ant-empty").waitFor({ timeout: 30000 });
    assert.deepEqual(
      await emptyStyle(),
      dynamicEmpty,
      "empty geometry must match existing design library",
    );
    await page.goto(libraryUrl);
    await page.getByRole("link", { name: /新\s*增/ }).click();
    await page.waitForURL(libraryUrl + "/new");
    const editor = page.locator("[data-dynamic-page-editor]");
    await editor.waitFor({ timeout: 30000 });
    assert.equal(await page.locator("[data-editor-dialog]").count(), 0);
    assert.equal(context.pages().length, 1);
    assert.equal(await page.locator("html").getAttribute("data-mishop-admin-theme"), theme);
    const format = editor.getByRole("combobox", { name: "源文件格式" });
    const before = await format.boundingBox();
    await editor.getByRole("button", { name: /保\s*存/, exact: true }).click();
    await editor.getByText("请填写模板名称", { exact: true }).waitFor();
    const after = await format.boundingBox();
    assert(
      before &&
        after &&
        Math.abs(before.y - after.y) < 0.5 &&
        Math.abs(before.height - after.height) < 0.5,
      "format must not shift on name validation",
    );
    const name = "测试动态模板 " + theme;
    await editor.getByRole("textbox", { name: "模板名称" }).fill(name);
    const source = editor.getByRole("textbox", { name: "源代码" });
    const sourceBounds = await source.boundingBox();
    const footerBounds = await editor.locator("[data-dynamic-source-footer]").boundingBox();
    assert(
      sourceBounds &&
        footerBounds &&
        sourceBounds.height > 300 &&
        Math.abs(sourceBounds.y + sourceBounds.height - footerBounds.y) < 2,
      "textarea must fill remaining left panel to its footer",
    );

    assert.equal(await editor.locator("header button").count(), 2);
    assert.equal(await editor.getByText("Tailwind CSS", { exact: true }).count(), 0);
    await editor.getByRole("button", { name: "全屏编辑" }).click();
    assert.equal(
      await editor.locator("[data-dynamic-source-panel]").getAttribute("data-code-expanded"),
      "true",
    );
    await page.keyboard.press("Escape");
    await page.mouse.move(0, 0);
    assert.equal(
      await editor.locator("[data-dynamic-source-panel]").getAttribute("data-code-expanded"),
      "false",
    );
    assert.ok((await editor.locator("[data-dynamic-highlight] span[style]").count()) > 0);
    await source.fill(
      'export default function Story() { return <h1 className="p-10">TSX Preview</h1>; }',
    );
    await editor.locator("input[type=file]").setInputFiles([
      {
        name: "sample.tsx",
        mimeType: "text/plain",
        buffer: Buffer.from(
          'export default function Story(){return <h1 className="p-10">TSX Preview</h1>}',
        ),
      },
      { name: "sample.css", mimeType: "text/css", buffer: Buffer.from("h1{color:rgb(12,34,56)}") },
    ]);
    await page.waitForFunction(() =>
      document.querySelector('textarea[aria-label="源代码"]')?.value.includes('className="p-10"'),
    );
    assert.ok((await source.inputValue()).includes("TSX Preview"));
    await editor.locator("input[type=file]").setInputFiles([
      { name: "one.tsx", mimeType: "text/plain", buffer: Buffer.from("wrong") },
      { name: "two.jsx", mimeType: "text/plain", buffer: Buffer.from("wrong") },
    ]);
    assert.ok((await source.inputValue()).includes("TSX Preview"));
    await editor.getByRole("button", { name: /格\s*式\s*化/ }).click();
    await page.waitForFunction(() =>
      document.querySelector('textarea[aria-label="源代码"]')?.value.includes("function Story() {"),
    );
    assert.ok((await source.inputValue()).includes("\n"));
    await editor.getByRole("tab", { name: "CSS", exact: true }).click();
    const custom = editor.getByRole("textbox", { name: "自定义 CSS" });
    await editor.getByRole("button", { name: /格\s*式\s*化/ }).click();
    await page.waitForFunction(() =>
      document.querySelector('textarea[aria-label="自定义 CSS"]')?.value.includes("h1 {\n"),
    );
    assert.ok((await custom.inputValue()).includes("\n"));
    await editor.getByRole("tab", { name: /^(TSX|JSX|HTML)$/ }).click();
    const build = editor.getByRole("button", { name: /构\s*建/, exact: true });
    await build.click({ timeout: 30000 });
    const frame = page
      .frameLocator("iframe[data-dynamic-preview]")
      .frameLocator("iframe[data-story-content]");
    await frame.getByRole("heading", { name: "TSX Preview" }).waitFor({ timeout: 30000 });
    assert.equal(await editor.locator("iframe").getAttribute("sandbox"), "allow-scripts");
    assert.equal(
      await frame
        .getByRole("heading", { name: "TSX Preview" })
        .evaluate((el) => !!el.getRootNode().host),
      true,
    );
    assert.ok(
      parseFloat(
        await frame
          .getByRole("heading", { name: "TSX Preview" })
          .evaluate((el) => getComputedStyle(el).paddingTop),
      ) > 0,
    );
    if (theme === "light") {
      await editor.locator('input[type="file"]').setInputFiles({
        name: "demo.jsx",
        mimeType: "text/plain",
        buffer: Buffer.from("export default function Story(){return <h2>JSX Preview</h2>;}"),
      });
      await build.click();
      await frame.getByRole("heading", { name: "JSX Preview" }).waitFor({ timeout: 30000 });
    } else {
      await editor.locator('input[type="file"]').setInputFiles({
        name: "demo.html",
        mimeType: "text/html",
        buffer: Buffer.from("<article><h1>HTML Preview</h1></article>"),
      });
      await editor.getByRole("tab", { name: "CSS", exact: true }).click();
      await editor.getByRole("textbox", { name: "自定义 CSS" }).fill("h1{color:rgb(0,120,30)}");
      await build.click();
      const heading = frame.getByRole("heading", { name: "HTML Preview" });
      await heading.waitFor({ timeout: 30000 });
      assert.equal(await heading.evaluate((el) => getComputedStyle(el).color), "rgb(0, 120, 30)");
      await editor.getByText("手机", { exact: true }).click();
      const box = await editor.locator("iframe").boundingBox();
      assert(box && box.width <= 390);
    }
    await editor.getByRole("button", { name: /保\s*存/, exact: true }).click();
    await page.waitForURL(libraryUrl);
    const original = library.locator("article").filter({ hasText: name });
    await original.waitFor({ timeout: 30000 });
    assert.deepEqual(await rowStyle(original), designStyle, "list row must match design library");
    await original.getByRole("button", { name: "编辑页面" }).click();
    await page.waitForURL(/\/dynamic-details\/[1-9][0-9]{0,9}$/);
    const existingUrl = page.url();
    await editor.getByRole("textbox", { name: "模板名称" }).waitFor();
    assert.equal(await editor.getByRole("textbox", { name: "模板名称" }).inputValue(), name);
    await page.reload();
    await editor.getByRole("textbox", { name: "模板名称" }).waitFor({ timeout: 30000 });
    assert.equal(page.url(), existingUrl);
    assert.equal(await editor.getByRole("textbox", { name: "模板名称" }).inputValue(), name);
    await editor.getByRole("button", { name: /取\s*消/ }).click();
    await page.waitForURL(libraryUrl);
    await original.getByRole("button", { name: "复制" }).click();
    await page.waitForURL(/\/new\?copy=/);
    await editor.getByRole("textbox", { name: "模板名称" }).fill("独立副本");
    await editor.getByRole("button", { name: /保\s*存/, exact: true }).click();
    await page.waitForURL(libraryUrl);
    const copied = library.locator("article").filter({ hasText: "独立副本" });
    await copied.waitFor();
    await copied.getByRole("button", { name: "更多设计操作" }).click();
    await page.getByRole("menuitem", { name: "删除", exact: true }).click();
    await page
      .locator(".ant-modal-confirm")
      .getByRole("button", { name: /删\s*除/ })
      .click();
    await copied.waitFor({ state: "detached" });
    for (const id of [42, 43]) {
      const productUrl = origin + "/admin/products/" + id;
      await page.goto(productUrl);
      const picker = page.locator("[data-dynamic-page-drafts]");
      await picker.locator('[data-dynamic-storage="session"]').count();
      await picker.getByRole("combobox", { name: "选择动态页面" }).click();
      await page.getByText(name, { exact: true }).last().click();
      await picker
        .getByText(id === 42 ? "1 个商品引用" : "2 个商品引用", { exact: true })
        .waitFor();
      if (id === 43) {
        await picker.getByRole("button", { name: "商品介绍编辑器", exact: true }).click();
        await page.waitForURL(/\/dynamic-details\/[1-9][0-9]{0,9}\?product=43/);
        await editor.getByText(/由 2 个商品共用/).waitFor({ timeout: 30000 });
        await editor.getByRole("button", { name: /保\s*存/, exact: true }).click();
        await page.waitForURL(productUrl);
        await picker.getByText(name, { exact: true }).waitFor();
      }
    }
    await page.goto(libraryUrl);
    await original.getByRole("button", { name: "更多设计操作" }).click();
    const protectedDelete = page.getByRole("menuitem").filter({ hasText: "不能删除" });
    await protectedDelete.waitFor();
    assert.equal(await protectedDelete.getAttribute("aria-disabled"), "true");
    await context.close();
    console.log(
      "Dynamic product detail " +
        theme +
        ": native list/empty parity, canonical editor/reload, compiler, copy/delete protection and cross-product selection PASS",
    );
  }
} finally {
  await browser.close();
}
