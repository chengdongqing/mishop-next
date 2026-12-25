/** Real native MiShop customization UI, on the isolated MySQL fixture only. */
import assert from "node:assert/strict";
import { fixtureRecords } from "./native-rpc-fixture-db";
import { createRequire } from "node:module";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN;
const token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN;
const browserPackage = process.env.MISHOP_TEST_BROWSER_PACKAGE;
if (!origin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || !token || !browserPackage)
  throw Error("Requires isolated native customization fixture and synthetic session");
const { chromium } = createRequire(browserPackage)("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const context = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  colorScheme: "light",
});
await context.addCookies([
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
const page = await context.newPage();
page.setDefaultNavigationTimeout(90000);
const errors: string[] = [];
const external: string[] = [];
const businessCalls: string[] = [];
const actionCalls: string[] = [];
page.on("request", (r: { url(): string; headers(): Record<string, string>; method(): string }) => {
  if (r.headers()["next-action"] && r.method() === "POST") actionCalls.push(r.url());
});
page.on("pageerror", (e: Error) => errors.push(e.message));
await page.route(
  "**/*",
  (r: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) => {
    const url = r.request().url();
    if (
      url.startsWith(origin + "/api/customization/") &&
      !/^\/api\/customization\/(?:media\/[^/]+|google-font\/[^/]+|export\/[^/]+|v1\/(?:assets\/[^/]+|fonts\/google\/assets\/[^/]+|artworks\/[^/]+\/export\/file)|public-preview\/[^/]+\/[^/]+\/(?:assets|mockups)\/[^/]+)$/.test(
        new URL(url).pathname,
      )
    ) {
      businessCalls.push(url);
      return r.abort();
    }
    if (url.startsWith(origin) || /^(data|blob):/.test(url)) return r.continue();
    external.push(url);
    return r.abort();
  },
);
const root = origin + "/admin/customization";
const button = (name: string) => page.getByRole("button", { name, exact: true });
try {
  const categories = await fixtureRecords("custom_category");
  const category = categories.find((item) => item.id === 1) ?? categories[0];
  assert.ok(category?.id, "fixture needs an artwork category");
  await page.goto(root + "/artworks");
  await page.getByRole("heading", { name: "设计库", exact: true }).waitFor({ timeout: 45000 });
  assert.equal(await page.locator("[data-admin-layout]").count(), 1);
  assert.equal(await page.getByRole("button", { name: "界面主题", exact: true }).count(), 1);
  await button(category.name).click();
  await button("创建设计").click();
  await page.waitForURL("**/admin/customization/artworks/create?**", { timeout: 45000 });
  const dialog = page.getByRole("dialog", { name: "创建设计" });
  await dialog.waitFor({ timeout: 45000 });
  const name = "Native editor browser " + Date.now();
  await dialog.getByLabel("设计名称").fill(name);
  await dialog.getByRole("button", { name: /确\s*定/ }).click();
  await page.waitForURL(/\/admin\/customization\/artworks\/\d+$/, { timeout: 45000 });
  const id = Number(page.url().split("/").at(-1));
  const canvas = page.locator("svg[data-artwork-canvas]");
  await canvas.waitFor({ timeout: 45000 });
  assert.equal(await page.locator(".pod-native-editor-frame").count(), 1);
  const frame = await page.locator(".pod-native-editor-frame").boundingBox();
  assert.ok(
    frame && frame.x === 0 && frame.y === 0 && frame.width === 1440 && frame.height === 1000,
    "editor fullscreen geometry",
  );
  const toolbar = page.getByRole("group", { name: "设计工具栏" });
  assert.equal(
    Math.round((await toolbar.boundingBox()).height),
    40,
    "editor toolbar original density",
  );
  assert.equal(
    await page.locator("[data-admin-header]").evaluate((el: HTMLElement) => el.inert),
    true,
  );
  await page.getByRole("button", { name: /^文\s*本$/ }).click();
  const selected = button("选择图层 Text Layer");
  await selected.waitFor({ timeout: 45000 });
  await selected.locator("..").getByRole("button", { name: "编辑图层" }).click();
  await page.waitForURL(/\/admin\/customization\/artworks\/\d+\/\d+$/);
  await page.getByRole("textbox", { name: "默认文本" }).fill("MiShop Native Editor");
  await page.getByRole("button", { name: "网格与辅助线" }).click();
  assert.equal(await page.getByRole("switch", { name: "智能辅助线" }).count(), 1);
  await page.getByRole("button", { name: "网格与辅助线" }).click();
  await button("返回图层列表").click();
  await button("保存&关闭").click();
  await page.waitForURL("**/admin/customization/artworks", { timeout: 45000 });
  assert.equal(
    await page.locator("[data-admin-header]").evaluate((el: HTMLElement) => el.inert),
    false,
  );
  const [saved] = await fixtureRecords("custom_template", id);
  assert.ok(saved);
  const text = saved.templates[0].layers.find((layer: { type: string }) => layer.type === "text");
  assert.equal(text.property.base_text.text, "MiShop Native Editor");
  assert.ok(text.tools.fontFamily);
  assert.ok(saved.preview_image);
  await page.getByRole("link", { name, exact: true }).waitFor({ timeout: 20000 });
  // Resource feature is the actual copied color category editor, with real V1 storage.
  await page.goto(root + "/color-categories");
  await page.getByRole("heading", { name: "颜色类别", exact: true }).waitFor({ timeout: 45000 });
  await page.getByRole("button", { name: "创建类别", exact: true }).first().click();
  const resourceName = "Native color category " + Date.now();
  const nameField = page.getByRole("textbox", { name: "类别名称", exact: true });
  await nameField.fill(resourceName);
  await page
    .locator("form")
    .filter({ has: nameField })
    .getByRole("button")
    .filter({ has: page.locator("[data-icon=save]") })
    .click();
  await page.getByText(resourceName, { exact: true }).first().waitFor({ timeout: 45000 });
  const resources = await fixtureRecords("custom_color_category");
  assert.ok(resources.some((item) => item.name === resourceName));
  // Actual product list uses a lightweight query module, no heavyweight native
  // renderer import; regression for development hot-reload list error.
  await page.goto(root + "/customized-products");
  await page.getByRole("heading", { name: "定制商品", exact: true }).waitFor({ timeout: 45000 });
  const expectedProduct = page.getByRole("link", { name: "合成定制商品（非销售）", exact: true });
  if (!(await expectedProduct.count())) {
    const entry = page.locator('a[href="/admin/customization/customized-products/new"]');
    await entry.waitFor();
    await page.goto(root + "/customized-products/new");
    await expectedProduct.waitFor({ timeout: 45000 });
  }
  assert.deepEqual(errors, []);
  assert.deepEqual(businessCalls, [], "No old native business REST calls");
  assert.ok(actionCalls.length >= 5, "Native editor/resources executed real Next Server Actions");
  // The test does not authorize external fonts/media; all synthetic assets same-host.
  console.log(
    "PASS native MiShop shell, category selection, create/text edit/smart guides/save+actual DB readback, UID routes, fullscreen geometry and native color category CRUD",
  );
} finally {
  await browser.close();
}
