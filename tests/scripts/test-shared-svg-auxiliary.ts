import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const dir = mkdtempSync(join(tmpdir(), "mishop-svg-aux-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const js = join(dir, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/shared-svg-auxiliary.tsx",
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
  await page.addScriptTag({ path: js });
  await page.waitForFunction(
    () =>
      document.querySelector("#swatch feDiffuseLighting") && document.querySelector("#crop image"),
  );
  const pixels = (selector: string) =>
    page.locator(selector).evaluate(async (node) => {
      const svg = node.cloneNode(true) as SVGSVGElement;
      svg.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const image = new Image();
      image.src =
        "data:image/svg+xml;charset=utf-8," +
        encodeURIComponent(new XMLSerializer().serializeToString(svg));
      await image.decode();
      const c = document.createElement("canvas");
      c.width = image.naturalWidth;
      c.height = image.naturalHeight;
      const ctx = c.getContext("2d")!;
      ctx.drawImage(image, 0, 0);
      const data = ctx.getImageData(0, 0, c.width, c.height).data;
      let hash = 0,
        green = 0,
        minX = c.width;
      for (let i = 0; i < data.length; i += 4) {
        hash = (hash + data[i] * 13 + data[i + 1] * 7 + data[i + 2] * 3 + data[i + 3]) >>> 0;
        if (data[i + 1] > 200 && data[i] < 20 && data[i + 3] > 100) {
          green++;
          minX = Math.min(minX, (i / 4) % c.width);
        }
      }
      return { hash, green, minX };
    });
  const beforeCrop = await pixels("#crop");
  const beforeLight = await pixels("#swatch svg");
  assert.ok(beforeCrop.green > 800 && beforeCrop.minX === 10);
  await page.locator("#move").click();
  await page.waitForFunction(() =>
    document
      .querySelector("#crop image")
      ?.closest("g[transform]")
      ?.getAttribute("transform")
      ?.includes("75"),
  );
  const afterCrop = await pixels("#crop");
  assert.ok(
    afterCrop.green === beforeCrop.green && afterCrop.minX === 75,
    "SVG positioning pixels did not move",
  );
  await page.locator("#light").click();
  await page.waitForFunction(
    () => document.querySelector("#swatch feDistantLight")?.getAttribute("elevation") === "75",
  );
  const afterLight = await pixels("#swatch svg");
  assert.notEqual(
    beforeLight.hash,
    afterLight.hash,
    "actual material swatch did not change with light",
  );
  assert.deepEqual(errors, []);
  console.log({ beforeCrop, afterCrop, beforeLight, afterLight });
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
