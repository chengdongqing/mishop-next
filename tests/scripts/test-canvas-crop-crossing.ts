import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type { CropRect, CropHandle } from "@/components/ui/canvas-crop-editor/geometry";
const work = mkdtempSync(join(tmpdir(), "mishop-crop-crossing-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/canvas-crop-crossing.tsx",
    "--bundle",
    "--platform=browser",
    `--outfile=${js}`,
    '--define:process.env.NODE_ENV="production"',
  ]);
  const page = await browser.newPage({
    viewport: { width: 1000, height: 800 },
    deviceScaleFactor: 2,
    reducedMotion: "reduce",
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent('<!doctype html><div id="app"></div>');
  await page.addScriptTag({ path: js });
  const crop = page.getByLabel("Crossing crop");
  await crop.waitFor();
  await page.waitForFunction(() => !!document.querySelector("#selection")?.textContent);
  const bounds = (await crop.boundingBox())!;
  const scale = (bounds.width - 16) / 1000;
  const point = (x: number, y: number) => ({
    x: bounds.x + 8 + x * scale,
    y: bounds.y + 8 + y * scale,
  });
  const read = async () =>
    JSON.parse((await page.locator("#selection").textContent())!) as CropRect;
  const waitFor = (expectation: Partial<CropRect>, tolerance = 3) =>
    page.waitForFunction(
      ({ expectation, tolerance }) => {
        const value = JSON.parse(document.querySelector("#selection")!.textContent!) as CropRect;
        return Object.entries(expectation).every(
          ([key, expected]) => Math.abs(value[key as keyof CropRect] - expected) <= tolerance,
        );
      },
      { expectation, tolerance },
    );
  const movePointer = async (x: number, y: number) => {
    const p = point(x, y);
    await page.mouse.move(p.x, p.y, { steps: 3 });
  };
  const startPointer = async (x: number, y: number) => {
    const p = point(x, y);
    await page.mouse.move(p.x, p.y);
    await page.mouse.down();
  };
  const center = async () => {
    const rect = await read();
    await startPointer(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await movePointer(500, 300);
    await page.mouse.up();
    await waitFor({ x: 500 - rect.width / 2, y: 300 - rect.height / 2 });
  };
  const shrink = async (width: number, height: number) => {
    const rect = await read();
    await startPointer(rect.x + rect.width, rect.y + rect.height);
    await movePointer(rect.x + width, rect.y + height);
    await page.mouse.up();
    await waitFor({ width, height });
    await center();
  };
  const near = (actual: number, expected: number, label: string) =>
    assert.ok(Math.abs(actual - expected) <= 3, `${label}: ${actual} !== ${expected}`);
  const cursor = () => crop.evaluate((canvas) => (canvas as HTMLElement).style.cursor);
  const crossing = async (handle: CropHandle, square: boolean) => {
    const rect = await read();
    const horizontal = /[ew]/.test(handle),
      vertical = /[ns]/.test(handle);
    const sx = handle.includes("w") ? -1 : 1;
    const sy = handle.includes("n") ? -1 : 1;
    const ax = horizontal ? (sx === -1 ? rect.x + rect.width : rect.x) : rect.x + rect.width / 2;
    const ay = vertical ? (sy === -1 ? rect.y + rect.height : rect.y) : rect.y + rect.height / 2;
    await startPointer(
      horizontal ? ax + sx * rect.width : ax,
      vertical ? ay + sy * rect.height : ay,
    );
    // At the anchor, both dimensions must retain the CSS-pixel minimum rather
    // than collapsing to zero or changing the original fixed anchor.
    await movePointer(ax, ay);
    const minimum = 40 / scale;
    await waitFor({
      width: horizontal ? minimum : rect.width,
      height: vertical ? minimum : rect.height,
    });
    const flipHandle = `${vertical ? (sy === -1 ? "s" : "n") : ""}${horizontal ? (sx === -1 ? "e" : "w") : ""}`;
    const flipWidth = horizontal ? 130 : rect.width;
    const flipHeight = vertical ? (square ? 130 : 110) : rect.height;
    await movePointer(horizontal ? ax - sx * flipWidth : ax, vertical ? ay - sy * flipHeight : ay);
    await waitFor({ width: flipWidth, height: flipHeight });
    const flipped = await read();
    assert.equal(await cursor(), `${flipHandle}-resize`);
    if (horizontal)
      near(sx === -1 ? flipped.x : flipped.x + flipped.width, ax, `${handle} flipped X anchor`);
    else near(flipped.x, rect.x, `${handle} unaffected X`);
    if (vertical)
      near(sy === -1 ? flipped.y : flipped.y + flipped.height, ay, `${handle} flipped Y anchor`);
    else near(flipped.y, rect.y, `${handle} unaffected Y`);
    // In the same captured-pointer gesture, reverse across the anchor again.
    const returnWidth = horizontal ? 160 : rect.width;
    const returnHeight = vertical ? (square ? 160 : 120) : rect.height;
    await movePointer(
      horizontal ? ax + sx * returnWidth : ax,
      vertical ? ay + sy * returnHeight : ay,
    );
    await waitFor({ width: returnWidth, height: returnHeight });
    const returned = await read();
    assert.equal(await cursor(), `${handle}-resize`);
    if (horizontal)
      near(sx === -1 ? returned.x + returned.width : returned.x, ax, `${handle} returned X anchor`);
    if (vertical)
      near(
        sy === -1 ? returned.y + returned.height : returned.y,
        ay,
        `${handle} returned Y anchor`,
      );
    if (square) near(returned.width, returned.height, "square ratio");
    await page.mouse.up();
    assert.ok(
      returned.x >= 0 &&
        returned.y >= 0 &&
        returned.x + returned.width <= 1000 &&
        returned.y + returned.height <= 600,
    );
    await center();
  };
  await shrink(250, 250);
  for (const handle of ["nw", "ne", "se", "sw"] as const) await crossing(handle, true);
  await page.getByRole("button", { name: "Free aspect" }).click();
  await waitFor({ width: 900, height: 540 });
  await shrink(250, 200);
  for (const handle of ["w", "e", "n", "s", "nw", "ne", "se", "sw"] as const)
    await crossing(handle, false);
  assert.equal(await page.locator("#crop canvas").count(), 1);
  assert.equal(await page.locator("#crop img,#crop svg,#crop button").count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "Native cropper: square four-corner and free aspect four-edge/four-corner anchor crossing, min size, cursor flip, repeated reverse gesture, one canvas passed.",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
