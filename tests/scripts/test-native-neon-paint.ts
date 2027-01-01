import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const work = mkdtempSync(join(tmpdir(), "mishop-native-neon-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/native-neon-paint.ts",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent("<!doctype html>");
  await page.addScriptTag({ path: js });
  await page.waitForFunction(() => !!Reflect.get(window, "nativeNeonResult"));
  const result = await page.evaluate(() => Reflect.get(window, "nativeNeonResult"));
  console.log(result);
  assert.deepEqual(errors, []);
  assert.deepEqual(result.animated, [false, true, true, true]);
  assert.ok(result.visible.every((n: number) => n > 100000));
  assert.equal(result.final.svg, 0);
  assert.equal(result.final.blob, 0);
  assert.ok(result.fixedDiff < 10000, "Fixed still changed beyond premultiplied rounding");
  assert.ok(result.pulseDiff > 100000);
  assert.ok(result.flowDiff > 100000);
  assert.ok(result.spectrumDiff > 100000);
  assert.equal(result.spectrumCycle, 0);
  assert.ok(result.pulseAlpha[0] > result.pulseAlpha[1] * 1.1);
  assert.ok(result.pulseAlpha[2] > result.pulseAlpha[1] * 1.1);
  assert.equal(result.continuingClock, 0);
  assert.equal(result.restartedClock, 0);
  assert.equal(result.next.fill, result.first.fill);
  assert.equal(result.next.stroke, result.first.stroke);
  assert.equal(result.next.blur, result.first.blur);
  assert.ok(result.next.gradient > result.first.gradient);
  assert.ok(result.movedDiff > 100000);
  assert.equal(result.emptyAlpha, 0);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
