/** Side-by-side native SVG and Canvas material comparison, not raster SVG in Canvas. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
const work = mkdtempSync(join(tmpdir(), "mishop-svg-material-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/svg-material-parity.tsx",
    "--bundle",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ viewport: { width: 700, height: 1800 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent('<!doctype html><div id="fixture"></div>');
  await page.addScriptTag({ path: js });
  await page.waitForFunction(() => Reflect.get(window, "materialPairsReady"));
  const svg = page.locator("[data-svg-material]");
  assert.equal(await svg.count(), 12);
  assert.equal(await svg.locator("image,foreignObject,canvas").count(), 0);
  assert.equal(await svg.locator('[result="heightField"]').count(), 12);
  assert.ok((await svg.locator("feDiffuseLighting").count()) >= 12);
  assert.ok((await svg.locator('[result="normalization"]').count()) >= 1);
  assert.equal(await svg.locator("feSpecularLighting").count(), 9);
  const pairs = page.locator("[data-pair]");
  const images: Buffer[][] = [];
  const stats = [];
  const diff = (a: Buffer, b: Buffer) => a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0);
  for (let i = 0; i < 12; i++) {
    const screenshot = await pairs.nth(i).screenshot();
    const get = (left: number) =>
      sharp(screenshot)
        .extract({ left, top: 0, width: 320, height: 140 })
        .removeAlpha()
        .raw()
        .toBuffer();
    const [svgPixels, canvasPixels] = await Promise.all([get(0), get(320)]);
    images.push([svgPixels, canvasPixels]);
    // Compare only active pixels so empty background cannot hide a mismatch.
    const base = [185, 141, 97];
    const visible = (p: Buffer) => p.reduce((sum, v, j) => sum + Math.abs(v - base[j % 3]), 0);
    let active = 0,
      error = 0;
    for (let j = 0; j < svgPixels.length; j += 3) {
      const activity = (p: Buffer) =>
        Math.abs(p[j] - base[0]) + Math.abs(p[j + 1] - base[1]) + Math.abs(p[j + 2] - base[2]);
      if (Math.max(activity(svgPixels), activity(canvasPixels)) <= 6) continue;
      active++;
      error +=
        Math.abs(svgPixels[j] - canvasPixels[j]) +
        Math.abs(svgPixels[j + 1] - canvasPixels[j + 1]) +
        Math.abs(svgPixels[j + 2] - canvasPixels[j + 2]);
    }
    stats.push({
      i,
      visibleSvg: visible(svgPixels),
      visibleCanvas: visible(canvasPixels),
      active,
      meanActiveDiff: error / (active * 3),
    });
  }
  console.log("Independent SVG/Canvas material comparisons", stats);
  for (const row of stats) {
    assert.ok(
      row.visibleSvg > 20000 && row.visibleCanvas > 20000,
      "Material must be visible in both engines",
    );
    assert.ok(row.meanActiveDiff < 15, "Material engines should render comparable visual results");
  }
  for (let i = 0; i < 5; i++)
    for (let j = i + 1; j < 5; j++) assert.ok(diff(images[i][0], images[j][0]) > 10000);
  for (let i = 5; i < 12; i++)
    assert.ok(
      diff(images[1][0], images[i][0]) > 10000,
      "SVG material controls must change visible result",
    );
  assert.deepEqual(errors, []);
  if (process.env.MATERIAL_SCREENSHOT)
    await page.locator("#fixture").screenshot({ path: process.env.MATERIAL_SCREENSHOT });
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
