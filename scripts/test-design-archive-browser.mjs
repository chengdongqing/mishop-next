import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import mysql from "mysql2/promise";
import { chromium } from "playwright-core";

const origins = [process.env.MISHOP_ZIP_SOURCE_ORIGIN, process.env.MISHOP_ZIP_TARGET_ORIGIN];
const names = ["mishop_zip_source", "mishop_zip_target"];
const urls = [process.env.MISHOP_ZIP_SOURCE_DB, process.env.MISHOP_ZIP_TARGET_DB];
for (let index = 0; index < urls.length; index++) {
  const target = new URL(urls[index] ?? "");
  assert(
    target.protocol === "mysql:" &&
      target.hostname === "127.0.0.1" &&
      target.port &&
      target.port !== "3306" &&
      target.pathname === "/" + names[index],
  );
  assert.match(origins[index] ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
}
assert.notEqual(...origins);
const email = process.env.MISHOP_SEED_ADMIN_EMAIL;
const password = process.env.MISHOP_SEED_ADMIN_PASSWORD;
assert.equal(email, "zip-fixture@example.invalid");
assert(password);
const source = await mysql.createConnection(urls[0]);
const target = await mysql.createConnection(urls[1]);
const library = "/admin/customization/artworks";
const name = "Synthetic ZIP design";
const png = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a2E0AAAAASUVORK5CYII=",
  "base64",
);
const image = "/api/customization/media/zip-source-image";
let browser;
async function seed(db, collection, id, fields) {
  await db.execute("INSERT INTO customization_records(collection,id,payload) VALUES(?,?,?)", [
    collection,
    id,
    JSON.stringify({ id, ...fields }),
  ]);
}
try {
  for (const db of [source, target]) {
    const [[owner]] = await db.query("SELECT email FROM users WHERE id=1");
    assert.equal(owner.email, email);
    const [[meta]] = await db.query("SELECT next_id FROM customization_meta WHERE id=1");
    assert.equal(meta.next_id, 1);
  }
  await seed(source, "custom_cli_part_category", 2, { name: "Shared", pid: 0, type: "1" });
  await seed(source, "custom_resource_relation", 3, {
    name: "Image",
    relation_id: 2,
    type: "image",
    image,
  });
  const layer = {
    id: 1,
    layer_id: 1,
    title: "Synthetic image",
    name: "Synthetic image",
    type: "image",
    pid: 0,
    visible: true,
    selectable: true,
    url: image,
    index_layer: 0,
    tools: {
      left: 100,
      top: 100,
      width: 100,
      height: 100,
      angle: 0,
      originX: "center",
      originY: "center",
      opacity: 1,
    },
    property: { clipart: { category: { valueCategoryId: 2, valueDefault: 3 } } },
  };
  await seed(source, "custom_template", 4, {
    name,
    width: 300,
    high: 300,
    type: "1",
    style: "PNG-RGB",
    status: "0",
    publish: false,
    preview_image: image,
    templates: [1, 2].map((tid) => ({
      id: tid,
      tid,
      name: "Template " + tid,
      width: 300,
      high: 300,
      layers: [layer],
    })),
  });
  await source.execute(
    "INSERT INTO customization_media(media_key,mime,bytes) VALUES(?,'image/png',?)",
    ["zip-source-image", png],
  );
  await source.query("UPDATE customization_meta SET next_id=10 WHERE id=1");
  await target.query("UPDATE customization_meta SET next_id=20 WHERE id=1");

  browser = await chromium.launch({
    headless: true,
    executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: ["--no-first-run", "--disable-background-networking"],
  });
  async function setup(origin) {
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.route("**/*", (route) => {
      const url = route.request().url();
      return url.startsWith(origin + "/") || /^(data|blob):/.test(url)
        ? route.continue()
        : route.abort();
    });
    await context.addCookies([{ name: "locale", value: "zh-CN", url: origin }]);
    const page = await context.newPage();
    const anonymous = await page.request.get(
      origin + "/api/admin/customization/design-archive?artworkId=4",
    );
    assert.equal(anonymous.status(), 401);
    await page.goto(origin + "/auth/signin");
    await page.locator('input[name="identifier"]').fill(email);
    await page.locator('input[name="password"]').fill(password);
    await page
      .locator("label")
      .filter({ has: page.locator('input[name="agreed"]') })
      .click();
    await page.getByRole("button", { name: "登录", exact: true }).click();
    await page.waitForURL((url) => !url.pathname.includes("/auth/signin"), { timeout: 30000 });
    await page.goto(origin + library);
    await page.getByRole("heading", { name: "设计库", exact: true }).waitFor();
    return page;
  }

  const from = await setup(origins[0]);
  await from.getByRole("link", { name, exact: true }).waitFor();
  const downloading = from.waitForEvent("download");
  await from.getByRole("button", { name: "更多设计操作", exact: true }).click();
  await from.getByRole("menuitem", { name: "导出设计" }).click();
  const download = await downloading;
  assert.equal(download.suggestedFilename(), "artwork-4.zip");
  const file = await download.path();
  assert(file);

  const to = await setup(origins[1]);
  const forbidden = await to.request.post(origins[1] + "/api/admin/customization/design-archive", {
    headers: { origin: "http://other.invalid", "content-type": "application/zip" },
    data: png,
  });
  assert.equal(forbidden.status(), 403);
  const entries = unzipSync(await readFile(file));
  const legacy = JSON.parse(strFromU8(entries["manifest.json"]));
  assert(!("category_id" in legacy.design));
  legacy.design.category_id = 987;
  const incomplete = structuredClone(legacy);
  incomplete.options = [];
  entries["manifest.json"] = strToU8(JSON.stringify(incomplete));
  entries["manifest.sha256"] = strToU8(
    createHash("sha256").update(entries["manifest.json"]).digest("hex"),
  );
  const rejected = await to.request.post(origins[1] + "/api/admin/customization/design-archive", {
    headers: { origin: origins[1], "content-type": "application/zip" },
    data: Buffer.from(zipSync(entries, { level: 0 })),
  });
  assert.equal(rejected.status(), 400);
  const [[afterRejection]] = await target.query(
    "SELECT next_id, (SELECT COUNT(*) FROM customization_records) AS records, (SELECT COUNT(*) FROM customization_media) AS assets FROM customization_meta",
  );
  assert.deepEqual({ ...afterRejection }, { next_id: 20, records: 0, assets: 0 });
  async function importZip(expectedMessage, input = file) {
    await to.getByRole("button", { name: "导入", exact: true }).click();
    const dialog = to.getByRole("dialog", { name: "导入设计" });
    await dialog.getByLabel("设计 ZIP 包").setInputFiles(input);
    const response = to.waitForResponse(
      (res) => res.url().includes("/design-archive") && res.request().method() === "POST",
    );
    await dialog.getByRole("button", { name: "开始导入" }).click();
    const result = await response;
    assert.equal(result.status(), 200);
    await to.getByText(expectedMessage, { exact: true }).waitFor();
    await dialog.waitFor({ state: "hidden" });
  }
  entries["manifest.json"] = strToU8(JSON.stringify(legacy));
  entries["manifest.sha256"] = strToU8(
    createHash("sha256").update(entries["manifest.json"]).digest("hex"),
  );
  await importZip("设计包已导入", {
    name: "legacy.zip",
    mimeType: "application/zip",
    buffer: Buffer.from(zipSync(entries, { level: 0 })),
  });
  await importZip("已存在导入结果");
  const [records] = await target.execute(
    "SELECT id,payload FROM customization_records WHERE collection='custom_template'",
  );
  assert.equal(records.length, 1);
  const { id, payload: design } = records[0];
  assert(!("category_id" in design));
  assert.equal(design.templates.length, 2);
  assert.equal(design.publish, false);
  const [assets] = await target.query("SELECT bytes FROM customization_media");
  assert.equal(assets.length, 1);
  assert.deepEqual(assets[0].bytes, png);
  assert.match(design.templates[0].layers[0].url, /^\/api\/customization\/media\/[a-f0-9]{64}$/);
  await to.getByRole("link", { name, exact: true }).click();
  await to.waitForURL(new RegExp("/admin/customization/artworks/" + id + "$"));
  await to.locator("svg[data-artwork-canvas]").waitFor();
  console.log("Isolated ZIP browser export, import, repeat, asset readback and editor passed.");
} finally {
  await browser?.close();
  await Promise.all([source.end(), target.end()]);
}
