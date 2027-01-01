import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type {} from "./fixtures/artwork-native-capture";
const work = mkdtempSync(join(tmpdir(), "mishop-native-capture-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/artwork-native-capture.ts",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") console.error(msg.text());
  });
  await page.addScriptTag({ path: js });
  const result = await page.evaluate(() => window.runCapture());
  console.log(result);
  assert.deepEqual([result.inspected.width, result.inspected.height], [640, 480]);
  assert.deepEqual(result.inspected.red, [255, 0, 0, 255]);
  assert.deepEqual(result.inspected.green, [0, 221, 0, 255]);
  assert.deepEqual(result.inspected.excluded, [0, 0, 0, 0]);
  assert.ok(result.inspected.texturePixels > 100);
  assert.deepEqual(result.dimensions, [640, 480, 300, 225]);
  assert.deepEqual(result.imageDimensions, [640, 480]);
  assert.deepEqual(result.rejected, ["image", "font", "texture"]);
  assert.deepEqual(result.counters, { svgCreates: 0, svgBlobs: 0 });
  assert.equal(result.unchanged, true);
  assert.equal(result.campaignMode.nativeRaster, true);
  assert.ok(result.campaignMode.pixels.green[1] > 180 && result.campaignMode.pixels.green[0] < 40);
  assert.ok(result.svgMode.svgCreates > 0 && result.svgMode.svgBlobs > 0);
  assert.deepEqual(result.svgMode.pixels.green, result.inspected.green);
  assert.ok(result.svgMode.pixels.texturePixels > 100, "Migrated SVG text texture is blank");
  console.log(
    "Native snapshot, save thumbnail, image export, strict assets and explicit SVG mode passed",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
