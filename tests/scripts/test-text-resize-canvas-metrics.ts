import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type {} from "./fixtures/text-resize-canvas-metrics";
const dir = mkdtempSync(join(tmpdir(), "mishop-native-resize-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(dir, "resize.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/text-resize-canvas-metrics.ts",
    "--bundle",
    "--platform=browser",
    "--outfile=" + js,
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  await page.addScriptTag({ path: js });
  const result = await page.evaluate(() => window.runTextResizeCanvasMetrics());
  assert.equal(result.svgCalls, 0);
  assert.equal(result.paragraphFont, 50);
  assert.ok(
    result.shaped && result.shapedWidth > 0 && result.shapedGlyphs === 0,
    "complex shaped run not preserved",
  );
  for (const row of result.rows) {
    assert.ok(row.font > 0 && Number.isFinite(row.font), `invalid resize ${row.text}`);
    assert.ok(
      row.width <= 240.01 && row.height <= 100.01,
      `native ink overflow ${row.text}: ${row.width}/${row.height}`,
    );
  }
  console.log(
    "Real Canvas-only text resize, paragraph fit and shaped curve metrics passed",
    result,
  );
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
