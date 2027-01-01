/** Exercise the actual Canvas material painter in Chromium with a real WebGL context. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const work = mkdtempSync(join(tmpdir(), "mishop-material-webgl-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/material-webgl.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.error(error.message);
  });
  await page.setContent('<!doctype html><div id="fixture"></div>');
  await page.addScriptTag({ path: js });
  await page.waitForFunction(() => !!Reflect.get(window, "materialResult"));
  const result = await page.evaluate(() => Reflect.get(window, "materialResult"));
  console.log(result);
  assert.equal(errors.length, 0);
  const assertMaterial = (value: typeof result, expectedDraws: number) => {
    assert.equal(value.draws, expectedDraws);
    assert.equal(value.svgBlobs, 0, "Materials must never generate SVG blobs");
    assert.ok(
      value.alpha.every((a: number) => a > 100000),
      "Every material must render visible glyphs",
    );
    assert.ok(
      value.finishDiff.every((d: number) => d > 10000),
      "Five finishes must be distinct",
    );
    for (const name of [
      "elevationDiff",
      "intensityDiff",
      "roughnessDiff",
      "textureDiff",
      "colorDiff",
      "depthDiff",
    ]) {
      assert.ok(value[name] > 10000, "Changing " + name + " must visibly alter the material");
    }
    assert.equal(value.localLightDiff, 0, "Local lighting must override global lighting");
    assert.ok(value.alpha[7] < value.alpha[1], "Reduced intensity must reduce total alpha");
  };
  assertMaterial(result, 14);
  // No WebGL: preserve the native material rather than use SVG or an unstyled glyph.
  const noGpu = await browser.newPage();
  await noGpu.setContent('<!doctype html><div id="fixture"></div>');
  await noGpu.evaluate(() => {
    const original = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      kind: string,
      ...args: unknown[]
    ) {
      return kind.startsWith("webgl") ? null : Reflect.apply(original, this, [kind, ...args]);
    } as typeof original;
  });
  await noGpu.addScriptTag({ path: js });
  await noGpu.waitForFunction(() => !!Reflect.get(window, "materialResult"));
  const fallback = await noGpu.evaluate(() => Reflect.get(window, "materialResult"));
  console.log("Canvas 2D material fallback", fallback);
  assertMaterial(fallback, 0);
  await noGpu.close();
  const lost = await browser.newPage();
  await lost.setContent('<!doctype html><div id="fixture"></div>');
  await lost.evaluate(() => {
    const original = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      original.apply(this, args);
      this.getExtension("WEBGL_lose_context")?.loseContext();
    };
  });
  await lost.addScriptTag({ path: js });
  await lost.waitForFunction(() => !!Reflect.get(window, "materialResult"));
  const lostResult = await lost.evaluate(() => Reflect.get(window, "materialResult"));
  console.log("Context loss material fallback", lostResult);
  assertMaterial(lostResult, 1);
  await lost.close();
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
