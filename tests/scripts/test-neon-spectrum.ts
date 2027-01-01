/** Native/actual React SVG parity, new selection, four locales, and frozen export. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
const work = mkdtempSync(join(tmpdir(), "mishop-spectrum-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--disable-gpu"],
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/neon-spectrum.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("http://localhost/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html lang="en"><body style="margin:0;background:#18141f"><div id="app"></div></body></html>',
    }),
  );
  await page.goto("http://localhost/");
  await page.addStyleTag({ content: readFileSync(join(work, "demo.css"), "utf8") });
  await page.addScriptTag({ path: js });
  const frame = async (selector: string) =>
    sharp(await page.locator(selector).screenshot())
      .removeAlpha()
      .raw()
      .toBuffer();
  const distance = (a: Buffer, b: Buffer) =>
    a.reduce((sum, v, i) => sum + Math.abs(v - b[i]), 0) / a.length;
  const snapshots = [];
  for (const ms of [0, 450, 900, 1800]) {
    await page.locator("#svg-editor svg,#svg-preview svg").evaluateAll((nodes, time) => {
      for (const node of nodes) {
        const svg = node as SVGSVGElement;
        svg.pauseAnimations();
        svg.setCurrentTime(time / 1000);
      }
    }, ms);
    await page.evaluate((time) => Reflect.get(window, "setNativeFrame")(time), ms);
    snapshots.push({
      editor: await frame("#svg-editor"),
      svg: await frame("#svg-preview"),
      canvas: await frame("#native-frame"),
    });
  }
  const [first, quarter, half, cycle] = snapshots;
  const metrics = {
    svgMotion: distance(first.svg, half.svg),
    canvasMotion: distance(first.canvas, half.canvas),
    editorMotion: distance(first.editor, quarter.editor),
    svgCycle: distance(first.svg, cycle.svg),
    canvasCycle: distance(first.canvas, cycle.canvas),
    parity: snapshots.map((s) => distance(s.svg, s.canvas)),
    editorParity: snapshots.map((s) => distance(s.editor, s.svg)),
  };
  assert.ok(
    metrics.svgMotion > 2 && metrics.canvasMotion > 2 && metrics.editorMotion > 2,
    "Actual gradient halo does not move in all engines",
  );
  assert.ok(
    metrics.svgCycle < 0.8 && metrics.canvasCycle < 0.8,
    "Loop fails to return to original phase",
  );
  assert.ok(
    metrics.parity.every((d) => d < 5),
    "SVG and Canvas spectrum visual mismatch",
  );
  assert.ok(
    metrics.editorParity.every((d) => d < 2),
    "SVG editor and product preview diverged",
  );
  const fixed0 = await frame("#svg-frozen");
  await page.waitForTimeout(500);
  const fixed1 = await frame("#svg-frozen");
  assert.equal(distance(fixed0, fixed1), 0);
  assert.equal(await page.locator("#svg-frozen animateTransform").count(), 0);
  await page.waitForFunction(() => document.querySelector("#native-live canvas[data-ready]"));
  const live0 = await frame("#native-live");
  await page.waitForTimeout(450);
  const live1 = await frame("#native-live");
  assert.ok(distance(live0, live1) > 2, "Actual native live surface did not animate");
  assert.equal(await page.locator("#native-live svg").count(), 0);
  const names = await page.evaluate(() => Reflect.get(window, "validateBuyerForm")());
  assert.deepEqual(names, {
    "zh-CN": "Neon Flow",
    "zh-TW": "Neon Flow",
    en: "Neon Flow",
    ar: "Neon Flow",
  });
  const capture = await page.evaluate(() => Reflect.get(window, "validateCapture")());
  assert.equal(capture.canvasDiff, 0);
  assert.equal(capture.svgDiff, 0);
  assert.ok(capture.nativeAlpha > 100000 && capture.svgAlpha > 100000);
  assert.deepEqual(errors, []);
  console.log(
    "Neon flow actual SVG/editor vs Canvas (GPU disabled), user form/persistence and frozen capture",
    { metrics, names, capture },
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
