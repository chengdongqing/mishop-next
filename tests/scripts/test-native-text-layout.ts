import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type {} from "./fixtures/native-text-layout";

const work = mkdtempSync(join(tmpdir(), "mishop-native-text-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "text.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/native-text-layout.ts",
    "--bundle",
    "--platform=browser",
    "--outfile=" + js,
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  await page.addScriptTag({ path: js });
  const result = await page.evaluate(() => window.runNativeTextLayout());
  assert.ok(
    result.calls.some((x) => x.includes("First")),
    "paragraph not drawn by Canvas from authored text",
  );
  assert.equal(result.svgCalls, 0, "native text requested SVG elements");
  assert.ok(result.calls.join("").includes("最后一行"), "multilingual paragraph lost source text");
  assert.ok(result.inside > 50, "paragraph not visible");
  assert.equal(result.outside, 0, "paragraph ink escaped its frame");
  assert.ok(
    result.calls.filter((call) => call === "AB").length >= 2 && result.red > 10 && result.blue > 10,
    "colored text did not draw natively",
  );
  console.log("Native paragraph wrapping, frame clipping and color text verified", result);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
