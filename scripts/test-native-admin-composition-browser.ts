/** One isolated actual admin draft preview; no publish, cart or order write. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import mysql, { type RowDataPacket } from "mysql2/promise";
import sharp from "sharp";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN,
  token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN,
  pkg = process.env.MISHOP_TEST_BROWSER_PACKAGE,
  dbUrl = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (
  process.env.MISHOP_NATIVE_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !token ||
  !pkg ||
  !dbUrl
)
  throw Error("Requires synthetic fixture");
const parsed = new URL(dbUrl);
if (
  parsed.hostname !== "127.0.0.1" ||
  parsed.pathname !== "/mishop_test" ||
  !parsed.port ||
  parsed.port === "3306"
)
  throw Error("Invalid isolated DB");
const db = await mysql.createConnection(dbUrl);
const [p] = await db.query<RowDataPacket[]>("SELECT slug FROM products WHERE id=100");
assert.equal(p[0]?.slug, "native-fixture");
async function commerce() {
  const [r] = await db.query<RowDataPacket[]>(
    "SELECT (SELECT COUNT(*) FROM cart_items) AS cart,(SELECT COUNT(*) FROM orders) AS orders,(SELECT stocks FROM product_skus WHERE id=1000) AS stock",
  );
  return { ...r[0] };
}
const before = await commerce();
const { chromium } = createRequire(pkg)("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const ctx = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  colorScheme: "light",
});
await ctx.addCookies([
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
const errors: string[] = [],
  external: string[] = [];
await ctx.route(
  "**/*",
  (r: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) => {
    const url = r.request().url();
    if (url.startsWith(origin + "/") || /^(blob|data):/.test(url)) return r.continue();
    external.push(url);
    return r.abort();
  },
);
try {
  const page = await ctx.newPage();
  page.setDefaultTimeout(30000);
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(origin + "/admin/customization/customized-products/100");
  await page.getByRole("heading", { name: "合成定制商品（非销售）", exact: true }).waitFor();
  // AntD SSR interactive controls need hydration; polling provider is mounted.
  await page.waitForLoadState("networkidle").catch(() => {});
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: "关联设计", exact: true }).click();
  const designs = page.getByRole("dialog", { name: "选择设计", exact: true });
  await designs.getByRole("button", { name: "合成原生多模板设计", exact: true }).click();
  await page.getByRole("button", { name: "保存定制草稿", exact: true }).click();
  await page.getByText("草稿已保存", { exact: true }).waitFor();
  const dog = page.getByPlaceholder("Dog name", { exact: true });
  await dog.waitFor({ timeout: 45000 });
  console.log("actual draft form ready");
  await dog.fill("Draft Luna");
  await page.locator("svg.podSvg").first().getByText("Draft Luna", { exact: true }).waitFor();
  await page
    .getByRole("region", { name: "个性化表单" })
    .getByRole("button", { name: "预览", exact: true })
    .click();
  const designDialog = page.getByRole("dialog", { name: "设计预览", exact: true });
  const designImage = designDialog.locator('img[src^="blob:"]').first();
  await designImage.waitFor();
  assert.equal(
    await designImage.evaluate(
      async (e: HTMLImageElement) => (await (await fetch(e.src)).blob()).type,
    ),
    "image/png",
  );
  await designDialog.locator("button.ant-modal-close").click();
  const png = await sharp({
    create: { width: 600, height: 450, channels: 3, background: "#28aad4" },
  })
    .png()
    .toBuffer();
  await page
    .getByRole("region", { name: "实时商品效果" })
    .getByRole("button", { name: "添加图片", exact: true })
    .click();
  const library = page.getByRole("dialog").last();
  await library
    .locator("input[type=file]")
    .setInputFiles({ name: "draft-synthetic.png", mimeType: "image/png", buffer: png });
  await library
    .getByRole("group")
    .filter({ hasText: "draft-synthetic.png" })
    .locator("img")
    .click();
  await library.getByRole("button", { name: /选\s*择/ }).click();
  const editor = page.getByRole("dialog", { name: "模型编辑器", exact: true });
  await editor.getByRole("button", { name: /添加打印区域/ }).click();
  await page.getByRole("menuitem", { name: /合成原生多模板设计/ }).click();
  await editor.getByRole("button", { name: /保\s*存/ }).click();
  console.log("draft saved, mockup applied");
  const figure = page.locator('[data-native-mockup][data-mockup-readiness="ready"]');
  await figure.waitFor();
  // Wait for SVG use source and actual asset decode before rasterizing.
  await figure.locator('use[href="#artwork_910003"]').first().waitFor();
  const writes: string[] = [];
  page.on("request", (r: { method(): string; url(): string }) => {
    if (!["GET", "HEAD", "OPTIONS"].includes(r.method())) writes.push(r.url());
  });
  for (const [button, mime] of [["预览", "image/webp"]]) {
    await page
      .getByRole("region", { name: "个性化表单" })
      .getByRole("button", { name: button, exact: true })
      .click();
    const dialog = page.getByRole("dialog", { name: "效果预览", exact: true });
    const image = dialog.locator('img[src^="blob:"]').first();
    await image.waitFor();
    const output = await image.evaluate(async (e: HTMLImageElement) => {
      await e.decode();
      const response = await fetch(e.src);
      return { type: (await response.blob()).type, width: e.naturalWidth, height: e.naturalHeight };
    });
    assert.equal(output.type, mime);
    assert.ok(output.width > 100 && output.height > 100);
    assert.equal(await dialog.getByRole("link", { name: "下载图片", exact: true }).count(), 1);
    await dialog.locator("button.ant-modal-close").click();
  }
  assert.equal(
    await page.getByRole("button", { name: "加入购物车", exact: true }).isDisabled(),
    true,
  );
  assert.equal(await page.getByText("当前定制结算尚未开放。", { exact: true }).count(), 1);
  assert.deepEqual(await commerce(), before);
  assert.deepEqual(writes, []);
  assert.deepEqual(errors, []);
  assert.deepEqual(external, []);
  console.log(
    JSON.stringify({
      directDetail: true,
      draft: true,
      mockup: true,
      webp: true,
      png: true,
      checkoutDisabled: true,
      commerceUnchanged: true,
      errors,
    }),
  );
} catch (e) {
  const pages = ctx.pages();
  if (pages[0])
    console.error(
      "Synthetic visible page:",
      (
        await pages[0]
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(-2500),
    );
  throw e;
} finally {
  await browser.close();
  await db.end();
}
