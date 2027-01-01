import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type {} from "./fixtures/campaign-native-perspective";
const work = mkdtempSync(join(tmpdir(), "mishop-campaign-perspective-"));
try {
  const js = join(work, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/campaign-native-perspective.ts",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  for (const gpu of [true, false]) {
    const browser = await chromium.launch({
      executablePath:
        process.env.CHROME_EXECUTABLE ||
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      headless: true,
      args: gpu ? ["--enable-unsafe-swiftshader"] : ["--disable-webgl"],
    });
    try {
      const page = await browser.newPage();
      page.on("console", (msg) => {
        if (msg.type() === "error") console.error(msg.text());
      });
      await page.addScriptTag({ path: js });
      const result = await page.evaluate(() => window.testCampaignPerspective());
      console.log(gpu ? "WebGL projector" : "Native 2D fallback", result);
      assert.deepEqual(result.dims, [360, 260]);
      assert.equal(result.unchanged, true);
      assert.equal(result.svgCreates, 0);
      assert.equal(result.svgBlobs, 0);
      assert.ok(result.webglRequests >= 1, "shared projector was not invoked");
      assert.ok(gpu ? result.gpuDraws >= 3 : result.gpuDraws === 0, "wrong projector backend");
      const near = (pixel: number[], expected: number[], label: string) =>
        assert.ok(
          pixel.every((channel, i) => Math.abs(channel - expected[i]) <= 15),
          `${label}: ${pixel.join(",")} != ${expected.join(",")}`,
        );
      const expectedColors = [
        [255, 0, 0, 255],
        [0, 255, 0, 255],
        [0, 0, 255, 255],
        [255, 255, 0, 255],
      ];
      result.quadrants.forEach((sample, index) =>
        near(sample, expectedColors[index], `rotated projected quadrant ${index}`),
      );
      assert.ok(
        result.outsideMask.every((p) => p[3] <= 1),
        "pre-warp mask escaped the rotated projected print",
      );
      near(result.overlay[0], [255, 0, 255, 128], "projected image opacity and origin");
      near(result.overlay[1], [0, 255, 255, 128], "projected image opacity and origin");
      assert.ok(
        result.overlay.slice(2).every((p) => p[3] <= 1),
        "projected image mask escaped",
      );
      near(result.meet[1], [255, 0, 0, 255], "projected print fits the layer aspect ratio");
      assert.ok(
        [result.meet[0], result.meet[2]].every((p) => p[3] <= 1),
        "aspect-ratio letterbox was stretched",
      );
    } finally {
      await browser.close();
    }
  }
  console.log("Native campaign perspective export passes WebGL and 2D fallback.");
} finally {
  rmSync(work, { recursive: true, force: true });
}
