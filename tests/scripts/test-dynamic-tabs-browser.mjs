import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = process.env.MISHOP_DYNAMIC_TEST_ORIGIN;
if (
  process.env.MISHOP_DYNAMIC_EDITOR_TEST !== "1" ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin ?? "")
)
  throw Error("isolated fixture required");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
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
  const product = origin + "/admin/products/42";
  await page.goto(product, { waitUntil: "domcontentloaded", timeout: 90000 });
  await page.locator("[data-dynamic-library-mode=session]").waitFor({ timeout: 90000 });
  await page.getByRole("button", { name: /添加标签/ }).click();
  const rows = () => page.locator("[data-dynamic-tab-row]");
  await rows().nth(0).getByRole("textbox", { name: "标签名称" }).fill("我的概述");
  await page.getByRole("button", { name: /添加标签/ }).click();
  await rows().nth(1).getByRole("textbox", { name: "标签名称" }).fill("影像");
  await page.locator('input[name="name"]').fill("未保存商品名称");
  await rows().nth(1).getByRole("button", { name: "新建页面", exact: true }).click();
  const dialog = page.locator("[data-editor-dialog].dynamic-page-modal");
  const editor = dialog.locator("[data-dynamic-page-editor]");
  await editor.waitFor({ timeout: 90000 });
  assert.equal(page.url(), product);
  assert(
    [45, 48].includes(
      await editor
        .locator("[data-editor-header]")
        .evaluate((e) => e.getBoundingClientRect().height),
    ),
    "shared standard/glass editor header",
  );
  const headerBox = await editor.locator("[data-editor-header]").boundingBox();
  const spaceBox = await editor.locator("[data-editor-workspace]").boundingBox();
  assert(
    headerBox && spaceBox && spaceBox.y - headerBox.y - headerBox.height >= 7,
    "actual shared gap beneath header",
  );
  const box = await dialog.boundingBox();
  assert(
    box && Math.abs(box.width - 1440) < 2 && Math.abs(box.height - 900) < 2,
    "shared full viewport dialog",
  );
  assert.equal(page.context().pages().length, 1);
  await editor.getByRole("textbox", { name: "模板名称" }).fill("合成影像页面");
  await editor.getByText(/构建成功/).waitFor({ timeout: 90000 });
  const frame = editor.locator("iframe[data-dynamic-preview]");
  const inner = editor
    .frameLocator("iframe[data-dynamic-preview]")
    .frameLocator("iframe[data-story-content]");
  await inner.getByText("Product story", { exact: true }).waitFor();
  // React capture must finish before marking the child document; the
  // initial snapshot may be refreshed once at first build completion.
  await editor.getByRole("button", { name: /保\s*存/, exact: true }).waitFor();
  await page.waitForFunction(() =>
    [...document.querySelectorAll("[data-dynamic-page-editor] header button")].some(
      (b) => b.textContent?.replace(/\s/g, "") === "保存" && !b.disabled,
    ),
  );
  await inner.getByText("Product story", { exact: true }).waitFor();
  await page.screenshot({ path: "/tmp/mishop-dynamic-editor-after.png" });

  await editor.locator('label:has(input[aria-label="手机"])').click();
  await editor.locator("[data-preview-viewport=mobile]").waitFor();
  await inner.locator("body").evaluate((el) => {
    el.dataset.persistProbe = "same-document";
  });
  const source = await editor.getByRole("textbox", { name: "源代码" }).inputValue();
  await editor.getByRole("button", { name: "全屏预览" }).click();
  await editor.locator("[data-preview-expanded=true]").waitFor();
  assert.equal(await inner.locator("body").getAttribute("data-persist-probe"), "same-document");
  assert.equal(await frame.evaluate((el) => el.style.width), "390px");
  await inner.locator("body").press("Escape");
  await editor.locator("[data-preview-expanded=false]").waitFor();
  assert.equal(await inner.locator("body").getAttribute("data-persist-probe"), "same-document");
  assert.equal(await editor.getByRole("textbox", { name: "源代码" }).inputValue(), source);
  await editor.locator('label:has(input[aria-label="桌面"])').click();
  const vp = editor.locator("[data-preview-viewport=desktop]");
  await vp.waitFor();
  const fills = () =>
    vp.evaluate(
      (el) =>
        Math.abs(
          el.getBoundingClientRect().width - el.parentElement.getBoundingClientRect().width,
        ) < 2,
    );
  for (let i = 0; i < 20 && !(await fills()); i++) await page.waitForTimeout(50);
  assert(await fills());
  await editor.getByRole("button", { name: "全屏预览" }).click();
  await editor.locator("[data-preview-expanded=true]").waitFor();
  for (let i = 0; i < 20 && !(await fills()); i++) await page.waitForTimeout(50);
  assert(await fills());
  await editor.getByRole("button", { name: "退出全屏" }).click();
  await editor.locator("[data-preview-expanded=false]").waitFor();

  await editor.getByRole("button", { name: /保\s*存/, exact: true }).click();
  await dialog.waitFor({ state: "detached", timeout: 30000 });
  assert.equal(page.url(), product);
  assert.equal(await page.locator('input[name="name"]').inputValue(), "未保存商品名称");
  assert.equal(
    await rows().nth(0).getByRole("textbox", { name: "标签名称" }).inputValue(),
    "我的概述",
  );
  assert.equal(await rows().nth(1).getByRole("textbox", { name: "标签名称" }).inputValue(), "影像");
  assert.equal(await rows().nth(1).getAttribute("data-dynamic-tab-slot"), "specs");
  await rows().nth(1).getByText("合成影像页面", { exact: true }).waitFor({ timeout: 30000 });
  assert.equal(await rows().nth(0).getByText("合成影像页面", { exact: true }).count(), 0);
  await rows().nth(1).getByRole("button", { name: "商品介绍编辑器", exact: true }).click();
  await editor.getByRole("textbox", { name: "模板名称" }).waitFor();
  assert.equal(
    await editor.getByRole("textbox", { name: "模板名称" }).inputValue(),
    "合成影像页面",
  );
  await editor.getByRole("textbox", { name: "模板名称" }).fill("不要保存");
  await editor.getByRole("button", { name: /取\s*消/, exact: true }).click();
  await page.getByRole("button", { name: /放\s*弃\s*并\s*关\s*闭/ }).click();
  await dialog.waitFor({ state: "detached" });
  assert.equal(page.url(), product);
  assert.equal(await page.locator('input[name="name"]').inputValue(), "未保存商品名称");
  await rows().nth(1).getByText("合成影像页面", { exact: true }).waitFor();
  console.log(
    "PASS shared full-screen EditorDialog, same URL, unsaved outer product intact, save selects only second tab, dirty cancel retains draft; independent preview full-screen preserves inner iframe document, device mode and source, Escape exits, desktop fills pane.",
  );
} finally {
  await browser.close();
}
