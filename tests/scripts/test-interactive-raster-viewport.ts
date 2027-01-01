import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
const work = mkdtempSync(join(tmpdir(), "mishop-viewport-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "viewport.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/interactive-raster-viewport.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    `--outfile=${js}`,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 1200, height: 400 },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent('<!doctype html><div id="app"></div>');
  await page.addStyleTag({ content: readFileSync(join(work, "viewport.css"), "utf8") });
  await page.addScriptTag({ path: js });
  await page.waitForFunction(
    () =>
      document.querySelectorAll("canvas[data-viewport-raster]").length === 2 &&
      !!document.querySelector("#design canvas[data-ready]"),
  );
  const sizes = () =>
    page.locator("#design canvas,#model canvas").evaluateAll((canvases) =>
      canvases.map((el) => {
        const canvas = el as HTMLCanvasElement;
        return {
          width: canvas.width,
          height: canvas.height,
          cssWidth: canvas.clientWidth,
          cssHeight: canvas.clientHeight,
          offset: parseFloat(canvas.style.left),
          offsetY: parseFloat(canvas.style.top),
        };
      }),
    );
  const initial = await sizes();
  for (const size of initial) {
    assert.ok(
      Math.abs(size.width / size.cssWidth - 2) < 0.01 &&
        Math.abs(size.height / size.cssHeight - 2) < 0.01,
    );
    assert.ok(size.width * size.height < 2_000_000);
  }
  // At 500% magnification the grid is now actually rendered at display DPI,
  // not a 12MP bitmap that the browser stretches to the complete artboard.
  const getGrid = async (id: string, region = { width: 500, height: 360 }) => {
    const img = await page.locator(`#${id}`).screenshot();
    return sharp(img)
      .extract({ left: 0, top: 0, ...region })
      .removeAlpha()
      .raw()
      .toBuffer();
  };
  const compare = async (region?: { width: number; height: number }) => {
    const a = await getGrid("svg", region);
    for (const id of ["design", "model"]) {
      const b = await getGrid(id, region);
      let error = 0,
        ink = 0;
      for (let i = 0; i < a.length; i++) {
        error += Math.abs(a[i] - b[i]);
        ink += Math.abs(a[i] - [32, 35, 41][i % 3]);
      }
      assert.ok(error / Math.max(ink, 1) < 0.035, `${id} grid at high zoom differs ${error / ink}`);
    }
  };
  await compare();
  // Scroll to authored coordinates (300,150) and prove drawing and hit
  // testing still use whole-artboard coordinates, not the cropped origin.
  await page.locator("[data-editor-viewport]").evaluateAll((els) =>
    els.forEach((el) => {
      el.scrollLeft = 1377;
      el.scrollTop = 643;
    }),
  );
  await page.waitForFunction(() =>
    [...document.querySelectorAll<HTMLCanvasElement>("#design canvas,#model canvas")].every(
      (c) => parseFloat(c.style.left) > 1000 && parseFloat(c.style.top) > 500,
    ),
  );
  const moved = await sizes();
  // Verify fractional-grid phase after non-grid-aligned scroll, away from
  // the test print-area marker (the three engines use different fill colors).
  await compare({ width: 160, height: 160 });
  console.log({ initial, moved });
  for (const id of ["design", "model"]) {
    const vp = await page.locator(`#${id}`).boundingBox();
    assert.ok(vp);
    await page.mouse.click(vp!.x + 145, vp!.y + 135);
    await page.waitForFunction(
      (value) => document.querySelector("#selected")?.textContent === value,
      id,
    );
  }
  await page.getByText("Separate Canvas").click();
  await page.waitForFunction(
    () => document.querySelectorAll("canvas[data-editor-controls-canvas][data-ready]").length === 2,
  );
  const assertOverlayHit = async (id: string) => {
    const overlay = page.locator(`#${id} canvas[data-editor-controls-canvas]`);
    const spot = await overlay.evaluate((el) => {
      const c = el as HTMLCanvasElement,
        r = c.getBoundingClientRect(),
        vp = c.closest<HTMLElement>("[data-editor-viewport]")!;
      const x = vp.getBoundingClientRect().left + 340 * 5 - vp.scrollLeft;
      const y = vp.getBoundingClientRect().top + 150 * 5 - vp.scrollTop - 19;
      const px = Math.round(((x - r.x) * c.width) / r.width),
        py = Math.round(((y - r.y) * c.height) / r.height);
      return {
        x,
        y,
        dpr: c.width / r.width,
        cssWidth: r.width,
        viewportWidth: vp.clientWidth,
        alpha: c.getContext("2d")!.getImageData(px, py, 1, 1).data[3],
        hit: document.elementFromPoint(x, y) === el,
      };
    });
    assert.ok(
      spot.hit && spot.alpha > 200 && Math.abs(spot.dpr - 2) < 0.01,
      "high-DPR separate controls are painted and hit at whole-scene coordinate",
    );
    assert.equal(
      spot.cssWidth,
      spot.viewportWidth,
      "overlay cost is bounded by workspace not 7200px artboard",
    );
    await page.mouse.click(spot.x, spot.y);
    await page.waitForFunction(
      (value) => document.querySelector("#selected")?.textContent === value,
      id + "-rotation",
    );
  };
  for (const id of ["design", "model"]) await assertOverlayHit(id);
  await page.locator("[data-editor-viewport]").evaluateAll((els) =>
    els.forEach((el) => {
      el.scrollLeft = 1427;
      el.scrollTop = 693;
    }),
  );
  await page.waitForTimeout(160);
  for (const id of ["design", "model"]) await assertOverlayHit(id);
  await page.getByText("Reset zoom").click();
  // 100% is still larger than the 360×240 viewport. Do not draw the
  // entire artboard just because its complete backing fits the GPU budget.
  await page.waitForTimeout(300);
  assert.equal(await page.locator("canvas[data-viewport-raster]").count(), 2);
  assert.equal(await page.locator("canvas[data-editor-zoom-preview]").count(), 0);
  await page.getByText("Fit small artwork").click();
  await page.locator("[data-editor-viewport]").evaluateAll((els) =>
    els.forEach((el) => {
      el.scrollLeft = 0;
      el.scrollTop = 0;
    }),
  );
  await page.waitForFunction(() => !document.querySelector("canvas[data-viewport-raster]"));
  await page.waitForFunction(() => !document.querySelector("canvas[data-editor-zoom-preview]"));
  assert.deepEqual(errors, []);
  console.log(
    "High zoom viewport: actual screen-resolution grids, scroll, separate controls DPR2 and hit tests, restore full raster passed.",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
