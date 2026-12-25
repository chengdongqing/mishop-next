import { fixtureUploadUrl } from "./native-rpc-fixture-db";
/** Requires disposable native fixture #100 and rich published design #910003
 * after migration 030. No server launched by this script, no real buyer/order. */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { createRequire } from "node:module";
import mysql, { type RowDataPacket } from "mysql2/promise";
import sharp from "sharp";

const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN,
  token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN,
  browserPackage = process.env.MISHOP_TEST_BROWSER_PACKAGE,
  database = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (
  process.env.MISHOP_NATIVE_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:[1-9]\d*$/.test(origin) ||
  !token ||
  !browserPackage ||
  !database
)
  throw Error("Requires isolated native mockup fixture");
const dbUrl = new URL(database);
if (
  dbUrl.protocol !== "mysql:" ||
  dbUrl.hostname !== "127.0.0.1" ||
  dbUrl.pathname !== "/mishop_test" ||
  !dbUrl.port ||
  dbUrl.port === "3306"
)
  throw Error("Invalid isolated DB");
const db = await mysql.createConnection(database);
try {
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT p.slug,c.published_revision,d.artwork_id,q.published_mockup_assets FROM products p JOIN product_customization_configs c ON c.product_id=p.id JOIN product_customization_designs d ON d.product_id=p.id LEFT JOIN product_customization_presentation q ON q.product_id=p.id WHERE p.id=100",
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].slug, "native-fixture");
  assert.equal(Number(rows[0].artwork_id), 910003);
  assert.ok(rows[0].published_revision, "requires already published rich test fixture");
} finally {
  await db.end();
}
const { chromium } = createRequire(browserPackage)("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const admin = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    colorScheme: "light",
  }),
  pub = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: "light" });
await admin.addCookies([
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
const errors: string[] = [],
  external: string[] = [];
for (const ctx of [admin, pub])
  await ctx.route(
    "**/*",
    (r: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) => {
      const url = r.request().url();
      if (url.startsWith(origin + "/") || /^(data|blob):/.test(url)) return r.continue();
      external.push(url);
      return r.abort();
    },
  );
const sha = (b: string | Uint8Array) => createHash("sha256").update(b).digest("hex");
const png = await sharp({ create: { width: 600, height: 450, channels: 3, background: "#28aad4" } })
  .png()
  .toBuffer();
async function pixels(bytes: Buffer) {
  return sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
}
try {
  const page = await admin.newPage();
  page.setDefaultNavigationTimeout(90000);
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(origin + "/admin/customization/customized-products/100");
  await page
    .getByRole("heading", { name: "合成定制商品（非销售）", exact: true })
    .waitFor({ timeout: 45000 });
  await page.getByRole("button", { name: "编辑样机", exact: true }).click();
  const upload = page.getByRole("button", { name: "上传样机底图", exact: true });
  await upload.waitFor();
  // Only the isolated fixture, and only the UI mutation through authenticated
  // admin upload. A previous run's mockup is deliberately not overwritten.
  assert.equal(
    await page.getByRole("textbox", { name: "样机名称", exact: true }).count(),
    0,
    "fresh synthetic mockup required",
  );
  const uploaded = page.waitForResponse(
    (r: { request(): { headers(): Record<string, string>; method(): string } }) =>
      r.request().method() === "POST" && Boolean(r.request().headers()["next-action"]),
  );
  await page
    .locator('input[type="file"][accept="image/png,image/jpeg,image/webp"]')
    .setInputFiles({ name: "synthetic-mockup.png", mimeType: "image/png", buffer: png });
  const uploadResponse = await uploaded;
  assert.equal(uploadResponse.status(), 200);
  const source = await fixtureUploadUrl("synthetic-mockup.png");
  assert.match(source, /^\/api\/customization\/media\/[A-Za-z0-9_-]{1,128}$/);
  const name = "Synthetic native mockup proof";
  await page.getByRole("textbox", { name: "样机名称", exact: true }).fill(name);
  await page.getByText("底图像素尺寸: 600 × 450", { exact: true }).waitFor();
  await page
    .locator(".ant-select")
    .filter({ has: page.getByRole("combobox", { name: "添加设计图层", exact: true }) })
    .click();
  await page
    .locator(".ant-select-dropdown")
    .filter({ visible: true })
    .getByText("合成原生多模板设计", { exact: true })
    .click();
  await page
    .locator(".ant-select")
    .filter({ has: page.getByRole("combobox", { name: "适用规格（留空全部）", exact: true }) })
    .click();
  await page
    .locator(".ant-select-dropdown")
    .filter({ visible: true })
    .getByText("仅预览", { exact: true })
    .click();
  await page.keyboard.press("Escape");
  for (const [label, value] of [
    ["左", "150"],
    ["上", "110"],
    ["宽", "300"],
    ["高", "225"],
    ["角度", "12"],
    ["不透明度", "0.8"],
  ]) {
    const field = page.getByRole("spinbutton", { name: label, exact: true });
    await field.fill(value);
    await field.press("Tab");
  }
  await page.getByRole("checkbox", { name: "矩形裁剪", exact: true }).check();
  for (const [label, value] of [
    ["矩形裁剪 左", "15"],
    ["矩形裁剪 上", "8"],
    ["矩形裁剪 宽", "275"],
    ["矩形裁剪 高", "210"],
  ]) {
    const field = page.getByRole("spinbutton", { name: label, exact: true });
    await field.fill(value);
    await field.press("Tab");
  }
  await page.getByRole("button", { name: "应用样机设置", exact: true }).click();
  await page.getByRole("button", { name: "保存定制草稿", exact: true }).click();
  await page.getByText("草稿已保存", { exact: true }).waitFor({ timeout: 30000 });
  await page.reload();
  await page.getByRole("button", { name: "编辑样机", exact: true }).click();
  await page.getByRole("textbox", { name: "样机名称", exact: true }).waitFor({ timeout: 30000 });
  assert.equal(
    await page.getByRole("textbox", { name: "样机名称", exact: true }).inputValue(),
    name,
  );
  assert.equal(
    await page.getByRole("spinbutton", { name: "角度", exact: true }).inputValue(),
    "12",
  );
  assert.equal(
    await page.getByRole("spinbutton", { name: "矩形裁剪 宽", exact: true }).inputValue(),
    "275",
  );
  await page.getByRole("button", { name: "应用样机设置", exact: true }).click();
  await page.getByRole("button", { name: "发布定制预览", exact: true }).click();
  await page.getByText("公开此商品的定制预览？", { exact: true }).waitFor();
  await page.getByRole("button", { name: /确\s*定/ }).click();
  await page.getByText("顾客定制预览已发布", { exact: true }).first().waitFor({ timeout: 45000 });
  const buyer = await pub.newPage();
  buyer.setDefaultNavigationTimeout(90000);
  buyer.on("pageerror", (e: Error) => errors.push(e.message));
  await buyer.goto(origin + "/products/100/customize?sku=1000");
  const dog = buyer.getByPlaceholder("Dog name", { exact: true }),
    cat = buyer.getByPlaceholder("Cat name", { exact: true });
  await dog.waitFor({ timeout: 45000 });
  const figure = buyer.getByRole("figure", { name, exact: true });
  await figure.waitFor();
  const image = figure.locator("img"),
    overlay = figure.locator("svg");
  const use = overlay.locator('use[href="#artwork_910003"]');
  await use.waitFor({ timeout: 30000 });
  assert.equal(await overlay.getAttribute("viewBox"), "0 0 600 450");
  assert.equal(await use.getAttribute("width"), "300");
  assert.equal(
    await use.locator("..").getAttribute("transform"),
    "translate(150 110) rotate(12 150 112.5)",
  );
  assert.equal(await use.locator("..").getAttribute("opacity"), "0.8");
  assert.equal(await overlay.locator("clipPath rect").getAttribute("width"), "275");
  const src = await image.getAttribute("src");
  assert.match(src, /^\/api\/customization\/public-preview\/100\/\d+\/mockups\/[a-f0-9]{64}$/);
  assert.equal(src.split("/").at(-1), sha(source + "\u0000" + sha(png)));
  const scoped = await buyer.request.get(origin + src);
  assert.equal(scoped.status(), 200);
  assert.equal(scoped.headers()["content-type"], "image/png");
  const bytes = await scoped.body();
  assert.equal(sha(bytes), sha(png));
  assert.equal(
    (await buyer.request.get(origin + src.replace(/[a-f0-9]{64}$/, "f".repeat(64)))).status(),
    404,
  );
  assert.notEqual(
    (await buyer.request.get(origin + source)).status(),
    200,
    "raw private upload cannot be accessed by buyer",
  );
  const revision = Number(src.split("/")[5]);
  assert.equal(
    (
      await buyer.request.get(origin + src.replace(`/100/${revision}/`, `/100/${revision + 1}/`))
    ).status(),
    404,
  );
  await dog.fill("Native Luna");
  await buyer.getByRole("button", { name: "Square dog", exact: true }).click();
  await buyer
    .locator('svg#artwork_910003 [data-layer="4-Dog name"]')
    .getByText("Native Luna", { exact: true })
    .waitFor();
  await buyer.evaluate(() => document.fonts.ready);
  const before = await pixels(await overlay.screenshot({ animations: "disabled" }));
  await buyer.getByText("Cat", { exact: true }).click();
  await dog.waitFor({ state: "hidden" });
  await cat.waitFor({ state: "visible" });
  await cat.fill("Native Milo");
  await buyer
    .locator('svg#artwork_910003 [data-layer="5-Cat name"]')
    .getByText("Native Milo", { exact: true })
    .waitFor();
  assert.equal(await buyer.locator('svg#artwork_910003 [data-layer="3-Pet clipart"]').count(), 0);
  const after = await pixels(await overlay.screenshot({ animations: "disabled" }));
  assert.equal(before.info.width, after.info.width);
  assert.equal(before.info.height, after.info.height);
  assert.equal(before.info.channels, 3);
  assert.equal(after.info.channels, 3);
  let changed = 0,
    base = 0,
    composited = 0;
  for (let i = 0; i < before.data.length; i += 3) {
    const diff =
      Math.abs(before.data[i] - after.data[i]) +
      Math.abs(before.data[i + 1] - after.data[i + 1]) +
      Math.abs(before.data[i + 2] - after.data[i + 2]);
    if (diff > 30) changed++;
    const diffBase =
      Math.abs(before.data[i] - 40) +
      Math.abs(before.data[i + 1] - 170) +
      Math.abs(before.data[i + 2] - 212);
    if (diffBase < 15) base++;
    if (diffBase > 50) composited++;
  }
  assert.ok(
    base > 1000 && composited > 1000,
    `mockup base and actual rendered artwork must both be visible: ${base}/${composited}`,
  );
  assert.ok(changed > 500, `live Dog → Cat must change composited pixels (actual ${changed})`);
  assert.deepEqual(errors, []);
  assert.deepEqual(
    external.filter(
      (url) => url !== "https://cdn.cnbj1.fds.api.mi-img.com/staticsfile/global/slogan2020.png",
    ),
    [],
  );
  console.log(
    `PASS native mockup admin upload, geometry/crop/SKU, persisted publication, scoped SHA, live SVG Dog→Cat ${changed} changed pixels`,
  );
} finally {
  await browser.close();
}
