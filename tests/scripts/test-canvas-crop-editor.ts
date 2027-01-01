import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const work = mkdtempSync(join(tmpdir(), "mishop-crop-core-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "crop.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/canvas-crop-editor.tsx",
    "--bundle",
    "--platform=browser",
    `--outfile=${js}`,
    '--define:process.env.NODE_ENV="production"',
  ]);
  const page = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 800, height: 650 },
    reducedMotion: "reduce",
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent('<!doctype html><div id="app"></div>');
  await page.addScriptTag({ path: js });
  const canvas = page.locator("[data-native-crop-canvas]");
  await canvas.waitFor();
  await page.waitForFunction(() => !!document.querySelector("#rect")?.textContent);
  const read = async () =>
    JSON.parse((await page.locator("#rect").textContent())!) as {
      x: number;
      y: number;
      width: number;
      height: number;
    };
  const stats = () =>
    page.evaluate(
      () => Reflect.get(window, "cropStats") as { originalDraws: number; updates: number },
    );
  assert.equal(await page.locator("#wrap canvas").count(), 1);
  assert.equal(await page.locator("#wrap img,#wrap svg,#wrap button").count(), 0);
  const current = await read();
  assert.equal(current.width / current.height, 1.5);
  const bounds = await canvas.boundingBox();
  assert.ok(bounds);
  const scale = (bounds!.width - 16) / 1000;
  const point = (x: number, y: number) => ({
    x: bounds!.x + 8 + x * scale,
    y: bounds!.y + 8 + y * scale,
  });
  // Physically resize the SE handle, then move the crop within both axes.
  const corner = point(current.x + current.width, current.y + current.height);
  await page.mouse.move(corner.x, corner.y);
  await page.mouse.down();
  await page.mouse.move(corner.x - 100, corner.y - 65, { steps: 14 });
  await page.mouse.up();
  const shrunk = await read();
  assert.ok(
    shrunk.width < current.width - 100 && Math.abs(shrunk.width / shrunk.height - 1.5) < 1e-6,
  );
  const center = point(shrunk.x + shrunk.width / 2, shrunk.y + shrunk.height / 2);
  await page.mouse.move(center.x, center.y);
  await page.mouse.down();
  const before = await stats();
  // Simulate many coalescable pointer events within one browser task while a
  // real pointer is captured; final source position must not lose the last event.
  await canvas.evaluate((el, p) => {
    for (let i = 1; i <= 100; i++)
      el.dispatchEvent(
        new PointerEvent("pointermove", {
          bubbles: true,
          clientX: p.x + i * 0.5,
          clientY: p.y + i * 0.3,
          pointerId: 1,
          buttons: 1,
        }),
      );
  }, center);
  await page.mouse.up();
  await page.waitForFunction(
    (previous) => JSON.parse(document.querySelector("#rect")!.textContent!).x > previous,
    shrunk.x,
  );
  const moved = await read();
  const after = await stats();
  assert.ok(moved.x > shrunk.x + 20 && moved.y > shrunk.y + 20);
  assert.equal(after.originalDraws, before.originalDraws, "Drag must reuse scaled photo");
  assert.ok(
    after.updates - before.updates <= 3,
    "100 pointer events should coalesce into few updates",
  );
  await page.getByText("Narrow").click();
  await page.waitForFunction(
    () =>
      document.querySelector<HTMLCanvasElement>("[data-native-crop-canvas]")!.clientWidth <= 290,
  );
  assert.deepEqual(await read(), moved, "Resizing display must not change crop source pixels");
  await page.getByText("Shape").click();
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>("[data-native-crop-canvas]")!;
    const x = c.getContext("2d")!;
    const crop = JSON.parse(document.querySelector("#rect")!.textContent!);
    const scale = (c.clientWidth - 16) / 1000;
    const dpr = c.width / c.clientWidth;
    const outside = x.getImageData(
      Math.round((8 + (crop.x + crop.width * 0.12) * scale) * dpr),
      Math.round((8 + (crop.y + crop.height * 0.12) * scale) * dpr),
      1,
      1,
    ).data[0];
    const inside = x.getImageData(
      Math.round((8 + (crop.x + crop.width * 0.5) * scale) * dpr),
      Math.round((8 + (crop.y + crop.height * 0.5) * scale) * dpr),
      1,
      1,
    ).data[0];
    return outside < 150 && inside > 245;
  });
  await canvas.focus();
  await page.keyboard.press("ArrowLeft");
  const keyed = await read();
  assert.ok(keyed.x < moved.x);
  await page.getByText("Disable").click();
  assert.equal(await canvas.getAttribute("aria-disabled"), "true");
  assert.deepEqual(errors, []);
  console.log({ current, shrunk, moved, before, after, keyed });
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
