import { fixtureUploadUrl } from "./native-rpc-fixture-db";
/** Runs only after test-native-mockup-browser.ts on disposable 030 fixture. */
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
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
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
const name = "synthetic-mockup.png";
try {
  const [rows] = await db.execute<RowDataPacket[]>(
    "SELECT p.slug,c.published_revision,d.artwork_id,q.published FROM products p JOIN product_customization_configs c ON c.product_id=p.id JOIN product_customization_designs d ON d.product_id=p.id JOIN product_customization_presentation q ON q.product_id=p.id WHERE p.id=100",
  );
  assert.equal(rows.length, 1);
  assert.equal(rows[0].slug, "native-fixture");
  assert.equal(Number(rows[0].artwork_id), 910003);
  assert.ok(rows[0].published_revision);
  const r =
    typeof rows[0].published === "string" ? JSON.parse(rows[0].published) : rows[0].published;
  assert.equal(r.mockups.length, 1);
  assert.equal(r.mockups[0].name, name);
  assert.equal(r.mockups[0].layers.length, 1);
  assert.ok(
    !r.mockups[0].layers[0].perspective,
    "Run only after fresh flat mockup browser regression",
  );
} finally {
  await db.end();
}
const { chromium } = createRequire(browserPackage)("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: [
    "--no-first-run",
    "--disable-background-networking",
    "--enable-unsafe-swiftshader",
    "--use-gl=angle",
    "--use-angle=swiftshader",
  ],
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
// Synthetic reproducible high-frequency pattern: quality knob must change bytes,
// and vivid red/green blocks allow actual overlay pixel verification.
const w = 120,
  h = 100,
  raw = Buffer.alloc(w * h * 3);
for (let y = 0; y < h; y++)
  for (let x = 0; x < w; x++) {
    const i = (y * w + x) * 3,
      noise = (x * 47 + y * 79 + x * y * 13) % 61;
    if (y < h / 2) {
      raw[i] = 190 + noise;
      raw[i + 1] = 15;
      raw[i + 2] = 20;
    } else {
      raw[i] = 15;
      raw[i + 1] = 185 + noise;
      raw[i + 2] = 20;
    }
  }
const png = await sharp(raw, { raw: { width: w, height: h, channels: 3 } })
  .png()
  .toBuffer();
try {
  const page = await admin.newPage();
  page.setDefaultNavigationTimeout(90000);
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(origin + "/admin/customization/customized-products/100");
  await page
    .getByRole("heading", { name: "合成定制商品（非销售）", exact: true })
    .waitFor({ timeout: 45000 });
  const choose = async (label: string, option: string) => {
    await page
      .locator(".ant-select")
      .filter({ has: page.getByRole("combobox", { name: label, exact: true }) })
      .click();
    await page.locator(".ant-select-dropdown:visible").getByText(option, { exact: true }).click();
  };
  // Actual 030 physical profile and fixed template for the host SKU. This is
  // later used for a second synthetic order, independently of the old file.
  await page.getByText("更多设置", { exact: true }).click();
  await choose("添加打印区域", "合成原生多模板设计");
  await page.getByRole("spinbutton", { name: "宽度 (mm)", exact: true }).waitFor();
  assert.equal(
    await page.getByRole("spinbutton", { name: "DPI", exact: true }).inputValue(),
    "300",
  );
  await page.getByText("关联设计模板和商品规格", { exact: true }).click();
  await choose("添加规格映射", "仅预览");
  await choose("合成原生多模板设计: 顾客自由选择模板", "Warm theme");
  await page
    .getByRole("dialog", { name: "关联设计模板和商品规格" })
    .getByRole("button", { name: /确\s*定/ })
    .click();
  await page.getByText("编辑打印区域", { exact: true }).click();
  await page.getByRole("switch", { name: "透视变换", exact: true }).click();
  await page.getByRole("button", { name: /编辑透视/ }).click();
  await page.getByText("精确尺寸", { exact: true }).click();
  // Nontrivial perspective: rectangular 300x225 source to exact quadrilateral.
  const corners = [
    ["tl X 坐标", "25"],
    ["tl Y 坐标", "10"],
    ["tr X 坐标", "285"],
    ["tr Y 坐标", "0"],
    ["bl X 坐标", "0"],
    ["bl Y 坐标", "225"],
    ["br X 坐标", "265"],
    ["br Y 坐标", "185"],
  ];
  for (const [label, value] of corners) {
    const field = page.getByRole("spinbutton", { name: label, exact: true });
    await field.fill(value);
    await field.press("Tab");
  }
  await page
    .getByRole("dialog", { name: "模型编辑器" })
    .getByRole("button", { name: /完\s*成/ })
    .click();
  await page
    .getByRole("dialog", { name: "模型编辑器" })
    .getByRole("button", { name: /添加图片/ })
    .click();
  const library = page.getByRole("dialog").last();
  await library
    .locator("input[type=file]")
    .setInputFiles({ name: "synthetic-overlay.png", mimeType: "image/png", buffer: png });
  await library
    .getByRole("group")
    .filter({ hasText: "synthetic-overlay.png" })
    .locator("img")
    .click();
  await library.getByRole("button", { name: /选\s*择/ }).click();
  const source = await fixtureUploadUrl("synthetic-overlay.png");
  assert.match(source, /^\/api\/customization\/media\/[A-Za-z0-9_-]{1,128}$/);
  const modelEditor = page.getByRole("dialog", { name: "模型编辑器" });
  await modelEditor.getByText("图片选项", { exact: true }).waitFor();
  await modelEditor.getByRole("button", { name: "位置", exact: true }).click();
  const overlayLeft = modelEditor.getByRole("spinbutton", { name: "左", exact: true }),
    overlayTop = modelEditor.getByRole("spinbutton", { name: "上", exact: true });
  await overlayLeft.waitFor();
  await overlayLeft.fill("30");
  await overlayLeft.press("Tab");
  await overlayTop.fill("40");
  await overlayTop.press("Tab");
  await modelEditor.getByRole("button", { name: /保\s*存/ }).click();
  const previewSwitch = page.getByRole("switch", { name: "显示商品样机预览按钮", exact: true });
  if ((await previewSwitch.getAttribute("aria-checked")) !== "true") await previewSwitch.click();
  async function publishQuality(quality: string) {
    const field = page.getByRole("spinbutton", { name: "预览图质量", exact: true });
    await field.fill(quality);
    await field.press("Tab");
    await page.getByRole("button", { name: /保存定制草稿/ }).click();
    await page.getByText("草稿已保存", { exact: true }).waitFor({ timeout: 30000 });
    await page.getByRole("button", { name: /发布定制预览/ }).click();
    await page.getByText("公开此商品的定制预览？", { exact: true }).waitFor();
    await page.getByRole("button", { name: /确\s*定/ }).click();
    await page.getByText("顾客定制预览已发布", { exact: true }).first().waitFor({ timeout: 45000 });
  }
  const buyer = await pub.newPage();
  buyer.setDefaultNavigationTimeout(90000);
  buyer.on("pageerror", (e: Error) => errors.push(e.message));
  async function preview() {
    await buyer.goto(origin + "/products/100/buy?sku=1000");
    const dog = buyer.getByPlaceholder("Dog name", { exact: true });
    await dog.waitFor({ timeout: 45000 });
    await dog.fill("Native Luna");
    await buyer.getByRole("button", { name: "Square dog", exact: true }).click();
    await buyer
      .locator('svg#artwork_910003 [data-layer="4-Dog name"]')
      .getByText("Native Luna", { exact: true })
      .waitFor();
    const figure = buyer
      .locator("[data-live-product-gallery]")
      .getByRole("figure", { name, exact: true })
      .first();
    // Read the actual persisted publication instead of assuming editor-generated IDs.
    const checkDb = await mysql.createConnection(database!);
    let printLayerId: number, overlayLayerId: number;
    try {
      const [rows] = await checkDb.execute<RowDataPacket[]>(
        "SELECT published FROM product_customization_presentation WHERE product_id=100",
      );
      const published =
        typeof rows[0]?.published === "string" ? JSON.parse(rows[0].published) : rows[0]?.published;
      const composition = published.mockups.find((c: { name: string }) => c.name === name);
      const print = composition.layers.find(
        (l: { type?: string; artworkId?: number }) => l.type !== "image" && l.artworkId === 910003,
      );
      const overlay = composition.layers.find((l: { type?: string }) => l.type === "image");
      assert.ok(print?.perspective && overlay, "actual published perspective and overlay");
      printLayerId = print.id;
      overlayLayerId = overlay.id;
    } finally {
      await checkDb.end();
    }
    const warp = figure.locator(`[data-mockup-layer="${printLayerId}"] [data-mockup-warp]`);
    try {
      await figure.locator(`[data-mockup-layer="${printLayerId}"] svg`).waitFor({ timeout: 15000 });
      await warp.waitFor({ timeout: 15000 });
      assert.equal(await figure.getAttribute("data-mockup-readiness"), "ready");
      assert.equal(await figure.getAttribute("data-mockup-mode"), "perspective");
    } catch (error) {
      const diagnostic = await figure
        .evaluate((el: HTMLElement) => {
          const canvas = el.firstElementChild as HTMLElement | null;
          const base = canvas?.querySelector("img");
          const source = [
            ...document.querySelectorAll<SVGSVGElement>('svg[id="artwork_910003"]'),
          ].map((s) => ({
            viewBox: s.getAttribute("viewBox"),
            width: s.getBoundingClientRect().width,
            height: s.getBoundingClientRect().height,
          }));
          return {
            status: el.getAttribute("data-mockup-readiness"),
            mode: el.getAttribute("data-mockup-mode"),
            text: el.textContent?.slice(0, 200),
            canvasWidth: canvas?.getBoundingClientRect().width,
            base: base && {
              complete: base.complete,
              width: base.naturalWidth,
              height: base.naturalHeight,
            },
            source,
            layers: [...el.querySelectorAll<HTMLElement>("[data-mockup-layer]")].map((n) => ({
              id: n.dataset.mockupLayer,
              width: n.getBoundingClientRect().width,
              height: n.getBoundingClientRect().height,
            })),
          };
        })
        .catch(() => ({ figure: "not mounted" }));
      throw new Error(`Perspective live stage failed: ${JSON.stringify(diagnostic)}`, {
        cause: error,
      });
    }
    // DOMMatrix actual computed style, not string-only: all corners match pixel coordinates.
    const actual = await warp.evaluate((node: HTMLElement) => {
      const m = new DOMMatrix(getComputedStyle(node).transform);
      return [
        [0, 0],
        [300, 0],
        [0, 225],
        [300, 225],
      ].map(([x, y]) => {
        const p = new DOMPoint(x, y, 0, 1).matrixTransform(m);
        return [p.x / p.w, p.y / p.w];
      });
    });
    const expected = [
      [25, 10],
      [285, 0],
      [0, 225],
      [265, 185],
    ];
    for (let i = 0; i < 4; i++) {
      assert.ok(Math.abs(actual[i][0] - expected[i][0]) < 0.05);
      assert.ok(Math.abs(actual[i][1] - expected[i][1]) < 0.05);
    }
    const overlay = figure.locator(`[data-mockup-layer="${overlayLayerId}"] image`);
    const url = await overlay.getAttribute("href");
    assert.match(url, /^\/api\/customization\/public-preview\/100\/\d+\/mockups\/[a-f0-9]{64}$/);
    assert.equal(url.split("/").at(-1), sha(source + "\u0000" + sha(png)));
    const read = await buyer.request.get(origin + url);
    assert.equal(read.status(), 200);
    assert.equal(sha(await read.body()), sha(png));
    const live = await sharp(await figure.locator("div").first().screenshot())
      .resize(600, 450, { fit: "fill" })
      .removeAlpha()
      .raw()
      .toBuffer({ resolveWithObject: true });
    const livePixel = (x: number, y: number) => [
      ...live.data.subarray((y * 600 + x) * 3, (y * 600 + x) * 3 + 3),
    ];
    const liveRed = livePixel(60, 60),
      liveGreen = livePixel(60, 110),
      liveBase = livePixel(5, 5);
    assert.ok(
      liveRed[0] > liveRed[1] + 80 && liveGreen[1] > liveGreen[0] + 80,
      `live overlay orientation mismatch ${liveRed}/${liveGreen}`,
    );
    assert.ok(liveBase[2] > liveBase[0] + 80, "live base visible");
    await buyer.getByRole("button", { name: "预览", exact: true }).click();
    const modal = buyer.getByRole("dialog", { name: "效果预览", exact: true });
    const img = modal.getByRole("img", { name, exact: true });
    await img.waitFor({ timeout: 45000 });
    const src = await img.getAttribute("src");
    assert.match(src, /^blob:/);
    const result = await buyer.evaluate(async (src: string) => {
      const blob = await (await fetch(src)).blob();
      return { mime: blob.type, bytes: Array.from(new Uint8Array(await blob.arrayBuffer())) };
    }, src);
    assert.equal(result.mime, "image/webp");
    const bytes = Buffer.from(result.bytes),
      decoded = await sharp(bytes).removeAlpha().raw().toBuffer({ resolveWithObject: true });
    assert.equal(decoded.info.width, 600);
    assert.equal(decoded.info.height, 450);
    assert.equal(decoded.info.channels, 3);
    const pixel = (x: number, y: number) => [
      ...decoded.data.subarray((y * 600 + x) * 3, (y * 600 + x) * 3 + 3),
    ];
    const red = pixel(60, 60),
      green = pixel(60, 110),
      base = pixel(5, 5);
    assert.ok(
      red[0] > red[1] + 100 && green[1] > green[0] + 100,
      `overlay and orientation mismatch ${red.join(",")} ${green.join(",")}`,
    );
    assert.ok(base[2] > base[0] + 100 && base[1] > base[0] + 80, "base image must remain");
    let design = 0;
    for (let y = 140; y < 280; y++)
      for (let x = 200; x < 400; x++) {
        const [r, g, b] = pixel(x, y);
        if (r > 120 && Math.abs(r - g) < 80 && Math.abs(g - b) < 100) design++;
      }
    assert.ok(design > 500, "actual warped native artwork must remain visible");
    await modal.getByRole("button", { name: /close|关闭/i }).click();
    return bytes;
  }
  await publishQuality("0.3");
  const low = await preview();
  await publishQuality("0.95");
  const high = await preview();
  assert.notEqual(sha(low), sha(high), "quality must alter encoded bytes");
  assert.ok(
    high.length > low.length,
    `high quality should retain more synthetic texture bytes: ${low.length}/${high.length}`,
  );
  assert.deepEqual(errors, []);
  assert.deepEqual(
    external.filter(
      (url) => url !== "https://cdn.cnbj1.fds.api.mi-img.com/staticsfile/global/slogan2020.png",
    ),
    [],
  );
  console.log(
    `PASS actual perspective corners, approved overlay, WebP 600x450 pixels, quality .3=${low.length} vs .95=${high.length} bytes`,
  );
} finally {
  await browser.close();
}
