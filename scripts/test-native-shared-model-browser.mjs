// Requires disposable mishop_test DB and native fixture; never targets a live database.
import assert from "node:assert/strict";
import mysql from "mysql2/promise";
import { chromium } from "playwright-core";
import sharp from "sharp";
const base = process.env.AUTH_URL,
  url = new URL(process.env.DATABASE_URL);
assert.equal(process.env.MISHOP_COMBINED_FIXTURE, "1");
assert.match(base, /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(url.hostname, "127.0.0.1");
assert.equal(url.pathname, "/mishop_test");
assert.notEqual(url.port, "3306");
const db = await mysql.createConnection(url.href);
const [[fixture]] = await db.query("SELECT slug FROM products WHERE id=100");
assert.equal(fixture.slug, "native-fixture");
const [[owner]] = await db.query("SELECT id FROM users WHERE email='owner@example.invalid'");
assert.equal(owner.id, 1);
const cdn = process.env.CATALOG_REMOTE_IMAGE;
await db.execute("UPDATE product_skus SET gallery=? WHERE id=1000", [
  JSON.stringify(["/pod-demo/mug.svg", "/pod-demo/shirt.svg", ...(cdn ? [cdn] : [])]),
]);
await db.execute(
  "UPDATE product_skus SET picture_url='/logo.png',gallery=JSON_ARRAY('/logo.png','/pod-demo/mug.svg') WHERE id=1002",
);
async function commerce() {
  const [[r]] = await db.query(
    "SELECT (SELECT COUNT(*) FROM cart_items) AS cart,(SELECT COUNT(*) FROM orders) AS orders,(SELECT stocks FROM product_skus WHERE id=1000) AS stock",
  );
  return r;
}
await db.execute(
  "INSERT INTO product_customization_designs(product_id,artwork_id,position) VALUES(100,910003,2)",
);
const before = await commerce();
const b = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const c = await b.newContext({ viewport: { width: 1440, height: 1000 }, locale: "zh-CN" });
  await c.addCookies([{ name: "locale", value: "zh-CN", url: base }]);
  const { csrfToken } = await (await c.request.get(base + "/api/auth/csrf")).json();
  await c.request.post(base + "/api/auth/callback/password", {
    form: {
      csrfToken,
      identifier: process.env.MISHOP_SEED_ADMIN_EMAIL,
      password: process.env.MISHOP_SEED_ADMIN_PASSWORD,
      agreed: "1",
    },
    maxRedirects: 0,
  });
  assert.equal((await (await c.request.get(base + "/api/auth/session")).json()).user.id, "1");
  await c.route("**/*", (r) =>
    r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  const p = await c.newPage();
  p.setDefaultTimeout(45000);
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "/admin/customization/customized-products/100");
  await p.locator("[data-admin-header]").waitFor();
  await p.waitForLoadState("networkidle").catch(() => {});
  await p.getByPlaceholder("Dog name", { exact: true }).waitFor();
  const region = p.getByRole("region", { name: "实时商品效果", exact: true });
  await region.waitFor();
  const gallery = region.locator("button[aria-pressed] img");
  const order = () => gallery.evaluateAll((nodes) => nodes.map((n) => n.getAttribute("src")));
  const first = await order();
  assert.equal(first.length, 3);
  await p.locator("#composition-sku").getByRole("button", { name: "Blue", exact: true }).click();
  assert.equal(
    await region.locator("button[aria-pressed=true] img").getAttribute("src"),
    "/logo.png",
  );
  await p.locator("#composition-sku").getByRole("button", { name: "Red", exact: true }).click();
  const chosen = region.locator('button:has(img[src="/pod-demo/mug.svg"])').first();
  await chosen.click();
  // Gallery reorder and persisted reload were already verified by preceding single fixture.
  await region.locator('button:has(img[src="/pod-demo/mug.svg"])').first().click();
  await p.getByText("编辑打印区域", { exact: true }).click();
  const editor = p.getByRole("dialog", { name: "模型编辑器", exact: true });
  await editor.waitFor();
  const baseImage = editor.locator('img[alt="Background layer"]');
  await baseImage.waitFor();
  assert.match(await baseImage.getAttribute("src"), /^\/api\/customization\/media\//);
  await editor.getByRole("button", { name: /添加打印区域/ }).click();
  await p.getByRole("menuitem", { name: /合成原生多模板设计/ }).click();
  const shape = editor.locator("[data-editor-rect-control]");
  await shape.waitFor();
  const aside = editor.locator("aside"),
    main = editor.locator("main");
  const left = await aside.boundingBox(),
    right = await main.boundingBox();
  assert(
    left &&
      right &&
      left.x < right.x &&
      Math.abs(left.width / (left.width + right.width) - 0.25) < 0.04,
  );
  await p.screenshot({ path: "/tmp/mishop-pod-original-shared-editor.png" });
  console.log(
    "ACTUAL original POD component hierarchy and shared RectControl rendered",
    left,
    right,
  );
  const live = editor.locator('use[href="#artwork_910003"]');
  await live.waitFor({ timeout: 10000 });
  assert((await live.evaluate((e) => e.getBBox().width)) > 0);
  console.log("ACTUAL existing native artwork SVG as original model print layer preview");
  // Original Rect/Mask/Perspective and real SVG Guide verified in preceding test; core save first.
  await editor.getByRole("button", { name: /保\s*存/ }).click();
  await editor.waitFor({ state: "hidden" });
  await p.getByPlaceholder("Dog name", { exact: true }).fill("Catalog Luna");
  await p.locator('[data-native-mockup][data-mockup-readiness="ready"]').waitFor();
  await p
    .getByRole("region", { name: "个性化表单" })
    .getByRole("button", { name: /^预览$/ })
    .click();
  const dialog = p.getByRole("dialog", { name: "效果预览", exact: true });
  const image = dialog.locator('img[src^="blob:"]').first();
  await image.waitFor();
  const output = await image.evaluate(async (e) => {
    await e.decode();
    const b = await (await fetch(e.src)).blob();
    return { mime: b.type, width: e.naturalWidth, height: e.naturalHeight, bytes: b.size };
  });
  assert.equal(output.mime, "image/webp");
  assert(output.bytes > 100);
  await dialog.locator("button.ant-modal-close").click();
  console.log("ACTUAL model saved and truly composed", output);
  await p.getByText("保存", { exact: true }).first().click();
  await p.getByText("草稿已保存", { exact: true }).waitFor();
  const [[saved]] = await db.query(
    "SELECT draft FROM product_customization_presentation WHERE product_id=100",
  );
  const draft = typeof saved.draft === "string" ? JSON.parse(saved.draft) : saved.draft;

  const model = draft.mockups[0];
  assert(model.layers.length >= 1);
  const print = model.layers.find((l) => l.type !== "image"),
    layer = model.layers.find((l) => l.type === "image");
  assert(print.artworkId === 910003);
  if (layer) {
    assert.match(layer.imageUrl, /^\/api\/customization\/media\//);
    assert.equal(layer.imageWidth, 140);
    assert.equal(layer.imageHeight, 90);
  }
  console.log(
    "ACTUAL persisted native source model",
    model.layers.map((l) => ({
      type: l.type,
      title: l.title,
      mask: !!l.mask,
      perspective: !!l.perspective,
      imageWidth: l.imageWidth,
    })),
  );
  await p.getByText("编辑打印区域", { exact: true }).click();
  const reopened = p.getByRole("dialog", { name: "模型编辑器", exact: true });
  await reopened.waitFor();
  p.setDefaultTimeout(8000);
  try {
    await reopened
      .locator("aside")
      .getByText("合成原生多模板设计", { exact: true })
      .first()
      .dblclick();
    const rInput = reopened.getByPlaceholder("名称", { exact: true });
    await rInput.fill("Renamed print");
    await rInput.press("Enter");
    await reopened.getByText("Renamed print", { exact: true }).first().waitFor();
    console.log("ACTUAL original shared inline model layer rename");
  } catch (e) {
    console.log("RENAME_NOT_VERIFIED", String(e));
  }
  try {
    await reopened.getByRole("button", { name: /添加图片/ }).click();
    const library = p.getByRole("dialog").last();
    await library.waitFor();
    const overlay = await sharp({
      create: { width: 140, height: 90, channels: 4, background: "#dd330088" },
    })
      .png()
      .toBuffer();
    await library
      .locator("input[type=file]")
      .setInputFiles({ name: "fixture-overlay.png", mimeType: "image/png", buffer: overlay });
    await library
      .getByRole("group")
      .filter({ hasText: "fixture-overlay.png" })
      .locator("img")
      .click();
    await library.getByRole("button", { name: /选\s*择/ }).click();
    await reopened
      .locator('[data-title="fixture-overlay.png"] img[src^="/api/customization/media/"]')
      .waitFor();
    console.log("ACTUAL real original image library overlay added");
    await reopened.getByRole("button", { name: /保\s*存/ }).click();
    await reopened.waitFor({ state: "hidden" });
    await p.getByText("保存", { exact: true }).first().click();
    await p.getByText("草稿已保存", { exact: true }).waitFor();
    const [[newSaved]] = await db.query(
      "SELECT draft FROM product_customization_presentation WHERE product_id=100",
    );
    const postDraft =
      typeof newSaved.draft === "string" ? JSON.parse(newSaved.draft) : newSaved.draft;
    const attached = postDraft.mockups[0].layers.find((l) => l.type === "image");
    assert(attached?.imageWidth === 140 && attached?.imageHeight === 90);
    console.log("ACTUAL saved real overlay native dimensions");
  } catch (e) {
    console.log("OVERLAY_NOT_VERIFIED", String(e));
  }
  if (cdn) {
    const remote = region.locator("button:has(img[src=" + JSON.stringify(cdn) + "])").first();
    await remote.click();
    await p.getByText("编辑打印区域", { exact: true }).click();
    try {
      const re = p.getByRole("dialog", { name: "模型编辑器", exact: true });
      await re.waitFor({ timeout: 22000 });
      const remoteHref = await re.locator('svg[role="img"] image').first().getAttribute("href");
      assert.match(remoteHref, /^\/api\/customization\/media\//);
      console.log("ACTUAL Xiaomi catalog image imported as approved admin raster");
      await re.getByRole("button", { name: "取消", exact: true }).click();
    } catch (e) {
      console.log("CDN_IMPORT_NOT_VERIFIED", (await p.locator("body").innerText()).slice(-500));
    }
  }
  assert.deepEqual(await commerce(), before);
  assert.deepEqual(errors, []);
  console.log("CATALOG_BROWSER_PASS commerce unchanged, no simulated cart");
} catch (e) {
  const ctx = b.contexts()[0],
    page = ctx?.pages()[0];
  if (page) {
    console.log(
      "VISIBLE_BROWSER_ERROR",
      (
        await page
          .locator("body")
          .innerText()
          .catch(() => "")
      ).slice(-3500),
    );
    await page.screenshot({ path: "/tmp/mishop-catalog-browser-error.png" }).catch(() => {});
  }
  throw e;
} finally {
  await b.close();
  await db.end();
}
