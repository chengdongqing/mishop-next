import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type {} from "./fixtures/native-text-direct";

const work = mkdtempSync(join(tmpdir(), "mishop-direct-text-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  // Explicitly prove the CPU material backend doesn't switch to SVG.
  args: ["--disable-webgl"],
});
try {
  const js = join(work, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/native-text-direct.ts",
    "--bundle",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  await page.addScriptTag({ path: js });
  const result = await page.evaluate(() => window.directTextTest());
  for (const p of result.paragraphs) {
    assert.equal(p.outside, 0);
    assert.ok(p.calls.length >= 3 && p.pixels > 1000, "paragraph disappeared");
    if (p.align === "top") assert.ok(p.topGap <= 4);
    else assert.ok(Math.abs(p.topGap - p.bottomGap) <= 3);
  }
  assert.ok(
    result.straight.pixels > 2000 && result.straight.red > 100 && result.straight.blue > 100,
  );
  assert.ok(
    result.straight.calls.includes("Hello عربية नमस्ते"),
    "straight contextual shaping split into isolated runs",
  );
  assert.ok(
    result.latin.pixels > 300 && result.latin.calls.includes("C"),
    "ordinary glyph curve failed",
  );
  assert.ok(
    result.shaped.pixels > 2000 && result.shaped.calls.includes(result.arabicText),
    "complex curve didn't draw one shaped run",
  );
  assert.ok(result.shaped.red > 100 && result.shaped.blue > 100, "complex curve lost multicolor");
  assert.ok(result.gold.pixels > 300 && result.gold.gold > 100, "CPU gold finish missing");
  assert.ok(
    result.bareGold.pixels > 300 && result.bareGold.gold > 100,
    "CPU gold without outline disappeared",
  );
  assert.equal(result.svgNodes, 0);
  assert.equal(result.svgBlobs, 0);
  console.log("Direct Canvas text, paragraph and complex curve browser regression passed", result);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
