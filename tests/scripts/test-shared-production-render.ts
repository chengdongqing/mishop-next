import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const dir = mkdtempSync(join(tmpdir(), "mishop-production-shared-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const js = join(dir, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/shared-production-render.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.setContent('<!doctype html><div id="app"></div>');
  const font = readFileSync(
    process.env.MISHOP_TEST_FONT ?? "/System/Library/Fonts/Supplemental/Arial.ttf",
  ).toString("base64");
  await page.evaluate(
    (data) => Object.assign(window, { approvedFontData: "data:font/ttf;base64," + data }),
    font,
  );
  await page.addScriptTag({ path: js });
  await page.waitForFunction(() => typeof window.renderPodPrintRegion === "function");
  const result = await page.evaluate(async () => {
    const output = await window.renderPodPrintRegion!(1);
    const image = new Image();
    image.src = output.dataUrl;
    await image.decode();
    const canvas = document.createElement("canvas");
    canvas.width = output.widthPx;
    canvas.height = output.heightPx;
    const c = canvas.getContext("2d")!;
    c.drawImage(image, 0, 0);
    const pixels = c.getImageData(0, 0, canvas.width, canvas.height).data;
    let green = 0,
      black = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      if (pixels[i + 1] > 200 && pixels[i] < 30 && pixels[i + 3] > 200) green++;
      if (pixels[i] < 40 && pixels[i + 1] < 40 && pixels[i + 2] < 40 && pixels[i + 3] > 200)
        black++;
    }
    return {
      width: output.widthPx,
      height: output.heightPx,
      green,
      black,
      groups: document.querySelectorAll("svg [data-layer]").length,
    };
  });
  assert.equal(result.width, 480);
  assert.equal(result.height, 280);
  assert.equal(result.groups, 3);
  assert.ok(result.green > 4000 && result.black > 100, "approved vector image or text missing");
  assert.deepEqual(errors, []);
  console.log(result);
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
