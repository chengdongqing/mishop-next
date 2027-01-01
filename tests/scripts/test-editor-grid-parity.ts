import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
const work = mkdtempSync(join(tmpdir(), "mishop-grid-parity-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "grid.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/editor-grid-parity.tsx",
    "--bundle",
    "--platform=browser",
    `--outfile=${js}`,
    '--define:process.env.NODE_ENV="production"',
  ]);
  for (const ratio of [1, 2]) {
    const page = await browser.newPage({
      deviceScaleFactor: ratio,
      viewport: { width: 900, height: 2200 },
    });
    await page.setContent('<!doctype html><div id="app"></div>');
    await page.addScriptTag({ path: js });
    await page.waitForFunction(() => document.querySelectorAll("canvas[data-ready]").length === 8);
    const results = [];
    for (const [i, pair] of (await page.locator("[data-grid-pair]").all()).entries()) {
      const screenshot = await pair.screenshot();
      const { width, height } = await sharp(screenshot).metadata();
      const half = width! / 2;
      const pixels = await Promise.all(
        [0, half].map((left) =>
          sharp(screenshot)
            .extract({ left, top: 0, width: half, height: height! })
            .removeAlpha()
            .raw()
            .toBuffer(),
        ),
      );
      const base = i % 2 ? [32, 35, 41] : [255, 255, 255];
      let svgInk = 0,
        canvasInk = 0,
        error = 0;
      for (let j = 0; j < pixels[0].length; j++) {
        svgInk += Math.abs(pixels[0][j] - base[j % 3]);
        canvasInk += Math.abs(pixels[1][j] - base[j % 3]);
        error += Math.abs(pixels[0][j] - pixels[1][j]);
      }
      const delta = Math.abs(canvasInk / svgInk - 1);
      results.push({
        zoom: [0.75, 1, 1.2, 2][Math.floor(i / 2)],
        dark: !!(i % 2),
        ratio,
        inkDifference: delta,
        colorError: error / svgInk,
      });
      assert.ok(delta < 0.02, `Grid color intensity differs: ${delta}`);
      // SVG's fractional 120% pattern rasterization may shift antialiasing
      // along dashed pixels; this must not change perceived ink intensity.
      const zoom = [0.75, 1, 1.2, 2][Math.floor(i / 2)];
      assert.ok(error / svgInk < (zoom === 1.2 ? 0.25 : 0.01), "Grid pixel parity regression");
    }
    console.log(results);
    await page.waitForFunction(
      () => document.querySelectorAll("canvas[data-capped-ready]").length === 4,
    );
    for (const pair of await page.locator("[data-capped-grid]").all()) {
      const screenshot = await pair.screenshot();
      const { width, height } = await sharp(screenshot).metadata();
      const third = width! / 3;
      const pixels = await Promise.all(
        [0, third, third * 2].map((left) =>
          sharp(screenshot)
            .extract({ left, top: 0, width: third, height: height! })
            .removeAlpha()
            .raw()
            .toBuffer(),
        ),
      );
      // Average per-row peak contrast around a major line, avoiding horizontal
      // crossings. A low-res cap previously washed out this contrast.
      const peak = (image: Buffer) => {
        let sum = 0,
          n = 0;
        for (let y = 8 * ratio; y < 92 * ratio; y++) {
          if (y % (25 * ratio) < 3 * ratio || y % (25 * ratio) > 22 * ratio) continue;
          let row = 0;
          for (let x = 95 * ratio; x < 105 * ratio; x++)
            row = Math.max(row, image[(y * third + x) * 3] - 32);
          sum += row;
          n++;
        }
        return sum / n;
      };
      const [svg, before, after] = pixels.map(peak);
      const zoom = await pair.getAttribute("data-capped-grid");
      console.log({ zoom, ratio, svg, before, after });
      assert.ok(after > before * 1.07, "Capped backing should retain stronger grid contrast");
      assert.ok(after < svg * 1.3, "Capped grid should not be over-amplified");
    }
    await page.close();
  }
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
