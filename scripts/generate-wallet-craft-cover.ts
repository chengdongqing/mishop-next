/** Regenerate the public wallet template cover from the portable archive.
 * No account, database or external resource is used. Every wallet and its
 * lettering is rendered by the same native Canvas engine as the editor. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { strFromU8, strToU8, unzipSync, zipSync } from "fflate";
import { chromium } from "playwright-core";
import sharp from "sharp";

const zipPath = "src/customization/builtin-templates/wallet-craft.zip";
const archive = unzipSync(readFileSync(zipPath));
const manifest = JSON.parse(strFromU8(archive["manifest.json"]));
const { design, assets } = manifest;
const editableLayers = JSON.stringify(design.templates.map((t: { layers: unknown }) => t.layers));
assert.equal(design.name, "钱包刻字 · 工艺样例");
assert.equal(design.templates.length, 1);
const coverTemplates = manifest.options
  .slice(0, 5)
  .map((option: { name: string; material: unknown }, index: number) => {
    const template = structuredClone(design.templates[0]);
    template.name = option.name;
    const text = template.layers.find((layer: { type: string }) => layer.type === "text");
    text.tools.material = option.material;
    text.tools.text = ["A. LIN", "LU", "M & J", "NORTH", "No. 07"][index];
    return template;
  });
const sources = new Map<string, string>();
for (const asset of assets) {
  const bytes = archive["assets/" + asset.sha256];
  assert.ok(bytes);
  sources.set(asset.ref, `data:${asset.mime};base64,${Buffer.from(bytes).toString("base64")}`);
}
function replace(value: unknown): unknown {
  if (typeof value === "string") return sources.get(value) ?? value;
  if (Array.isArray(value)) return value.map(replace);
  if (value && typeof value === "object")
    return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, replace(v)]));
  return value;
}
const artwork = replace({ id: 10, publish: true, ...design, templates: coverTemplates });
const work = mkdtempSync(join(tmpdir(), "mishop-wallet-cover-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--enable-unsafe-webgpu", "--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "cover.js");
  execFileSync("node_modules/.bin/esbuild", [
    "scripts/fixtures/wallet-craft-cover.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({
    viewport: { width: 1480, height: 1040 },
    deviceScaleFactor: 1,
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  // The source images are embedded from the authorized archive; no network.
  await page.route("**/*", (route) => route.abort());
  await page.route("http://localhost/wallet-cover", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><style>body{margin:0;background:#f3e9d9}</style><div id="app"></div>',
    }),
  );
  await page.goto("http://localhost/wallet-cover");
  await page.addStyleTag({ content: readFileSync(join(work, "cover.css"), "utf8") });
  await page.evaluate((art) => Object.assign(window, { walletCoverDesign: art }), artwork);
  await page.addScriptTag({ path: js });
  await page.waitForFunction(() => document.querySelectorAll("canvas[data-ready]").length === 5);
  assert.equal(await page.locator("canvas[data-failed-layers]").count(), 0);
  const stats = await page.evaluate(() => Reflect.get(window, "walletCoverStats")());
  assert.ok(stats.materials >= 5, "All five materials must actually use the native GPU painter");
  for (const label of ["A. LIN", "LU", "M & J", "NORTH", "No. 07"])
    assert.ok(stats.glyphs.includes(label), "Expected engraved text missing: " + label);
  const frames: Buffer[] = [];
  for (let i = 0; i < 5; i++) {
    const canvas = page.locator(`[data-wallet-cover="${i}"] canvas`);
    const screenshot = await canvas.screenshot();
    frames.push(await sharp(screenshot).resize(1440, 1000, { fit: "fill" }).png().toBuffer());
  }
  assert.deepEqual(errors, []);
  // One full wallet establishes the product, the other five tiles use tightly
  // cropped actual engraved areas so each finish remains legible in the grid.
  const tileWidth = 360,
    tileHeight = 300,
    gap = 10,
    margin = 10;
  const first = await sharp(frames[0])
    .resize(tileWidth, tileHeight, { fit: "contain", background: "#f3e9d9" })
    .png()
    .toBuffer();
  const tiles = [first];
  for (let i = 0; i < frames.length; i++) {
    const source = coverTemplates[i].layers.find((l: { type: string }) => l.type === "text").tools;
    const cropWidth = 650,
      cropHeight = Math.round((cropWidth * tileHeight) / tileWidth);
    const left = Math.min(1440 - cropWidth, Math.max(0, Math.round(source.left - cropWidth / 2)));
    const top = Math.min(1000 - cropHeight, Math.max(0, Math.round(source.top - cropHeight / 2)));
    tiles.push(
      await sharp(frames[i])
        .extract({ left, top, width: cropWidth, height: cropHeight })
        .resize(tileWidth, tileHeight)
        .png()
        .toBuffer(),
    );
  }
  const width = 3 * tileWidth + 2 * gap + 2 * margin;
  const height = 2 * tileHeight + gap + 2 * margin;
  const cover = await sharp({ create: { width, height, channels: 3, background: "#f3e9d9" } })
    .composite(
      tiles.map((input, i) => ({
        input,
        left: margin + (i % 3) * (tileWidth + gap),
        top: margin + Math.floor(i / 3) * (tileHeight + gap),
      })),
    )
    .webp({ quality: 90 })
    .toBuffer();
  // Update only derived previews inside the portable archive, never the
  // authored design layers and never the source database. Asset references
  // are content-addressed and rehashed; unchanged source assets keep bytes.
  const digest = (bytes: Uint8Array | string) => createHash("sha256").update(bytes).digest("hex");
  type Entry = { ref: string; sha256: string; mime: string; bytes: number };
  const entries = new Map<string, Entry>((assets as Entry[]).map((entry) => [entry.ref, entry]));
  const addPreview = (bytes: Buffer) => {
    const sha256 = digest(bytes);
    const ref = "/api/customization/media/" + sha256;
    entries.set(ref, { ref, sha256, mime: "image/webp", bytes: bytes.length });
    archive["assets/" + sha256] = new Uint8Array(bytes);
    return ref;
  };
  design.thumb_image = addPreview(cover);
  if ("thumb_image_url" in design) design.thumb_image_url = design.thumb_image;
  design.preview_image = addPreview(await sharp(frames[0]).webp({ quality: 91 }).toBuffer());
  if ("preview_image_url" in design) design.preview_image_url = design.preview_image;
  for (let i = 0; i < design.templates.length; i++) {
    const template = design.templates[i];
    const ref = addPreview(
      await sharp(frames[i]).resize(760, 528, { fit: "inside" }).webp({ quality: 90 }).toBuffer(),
    );
    template.thumb_image = ref;
    if ("thumb_image_url" in template) template.thumb_image_url = ref;
  }
  assert.equal(
    JSON.stringify(design.templates.map((t: { layers: unknown }) => t.layers)),
    editableLayers,
    "Editable source layers must not change",
  );
  const usedRefs = new Set<string>();
  const collect = (value: unknown) => {
    if (typeof value === "string") {
      if (entries.has(value)) usedRefs.add(value);
    } else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.values(value).forEach(collect);
  };
  collect({
    design,
    options: manifest.options,
    categories: manifest.categories,
    fonts: manifest.fonts,
  });
  manifest.assets = [...entries.values()]
    .filter((entry) => usedRefs.has(entry.ref))
    .sort((a, b) => (a.ref < b.ref ? -1 : a.ref > b.ref ? 1 : 0));
  const keep = new Set(manifest.assets.map((entry: Entry) => "assets/" + entry.sha256));
  for (const name of Object.keys(archive))
    if (name.startsWith("assets/") && !keep.has(name)) delete archive[name];
  const canonical = (value: unknown): unknown =>
    Array.isArray(value)
      ? value.map(canonical)
      : value && typeof value === "object"
        ? Object.fromEntries(
            Object.entries(value)
              .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
              .map(([key, part]) => [key, canonical(part)]),
          )
        : value;
  const json = JSON.stringify(canonical(manifest));
  archive["manifest.json"] = strToU8(json);
  archive["manifest.sha256"] = strToU8(digest(json));
  // This format uses stored ZIP entries exactly like the standard exporter;
  // the portable importer regression verifies the manifest and every asset.
  const refreshed = zipSync(archive, { level: 0 });
  writeFileSync(zipPath, refreshed);
  writeFileSync("public/pod-templates/wallet-craft.webp", cover);
  console.log(
    "Rendered five wallet materials through Canvas",
    stats.materials,
    "GPU draws; cover",
    width,
    height,
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
