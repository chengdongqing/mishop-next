/** Synthetic animated scene: count native alpha compositions per displayed frame. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

const work = mkdtempSync(join(tmpdir(), "mishop-artwork-cache-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/artwork-canvas-cache.ts",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await page.route("http://localhost/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html>" }),
  );
  await page.goto("http://localhost/");
  await page.addScriptTag({ path: js });
  const canvas = page.locator("canvas[data-test=surface]");
  await page.waitForFunction(() => document.querySelector("canvas[data-ready]"));
  type Bench = {
    counters(): { frames: number; masks: number };
    mutate(): void;
    resize(): void;
    unmount(): void;
  };
  const measure = () =>
    page.evaluate(async () => {
      const bench = (window as unknown as { cacheBench: Bench }).cacheBench;
      const before = bench.counters();
      const start = performance.now();
      await new Promise((resolve) => setTimeout(resolve, 1400));
      const after = bench.counters();
      return {
        frames: after.frames - before.frames,
        masks: after.masks - before.masks,
        fps: ((after.frames - before.frames) * 1000) / (performance.now() - start),
      };
    });
  const pixel = (x: number, y: number) =>
    canvas.evaluate(
      (c, p) => {
        const canvas = c as HTMLCanvasElement;
        return Array.from(
          canvas
            .getContext("2d")!
            .getImageData((p.x * canvas.width) / 360, (p.y * canvas.height) / 240, 1, 1).data,
        );
      },
      { x, y },
    );
  await page.waitForFunction(() => {
    const bench = (window as unknown as { cacheBench: Bench }).cacheBench;
    return bench.counters().frames >= 4;
  });
  assert.deepEqual(await pixel(25, 25), [208, 32, 16, 255]);
  assert.deepEqual(await pixel(65, 25), [16, 80, 224, 255]);
  const steady = await measure();
  console.log("Stable animated scene", steady);
  assert.ok(steady.frames > 2, "Animation stopped");
  if (process.env.MISHOP_BASELINE !== "1")
    assert.equal(steady.masks, 0, "Unchanged masks were recomposited");
  await page.evaluate(() => (window as unknown as { cacheBench: Bench }).cacheBench.mutate());
  await page.waitForFunction(
    () =>
      document
        .querySelector<HTMLCanvasElement>("canvas")!
        .getContext("2d")!
        .getImageData(50, 50, 1, 1).data[3] === 0,
  );
  assert.deepEqual(await pixel(65, 25), [16, 80, 224, 255]);
  await page.waitForTimeout(160);
  const changed = await measure();
  console.log("After mask edit", changed);
  if (process.env.MISHOP_BASELINE !== "1")
    assert.equal(changed.masks, 0, "Edited mask did not become cacheable again");
  await page.evaluate(() => (window as unknown as { cacheBench: Bench }).cacheBench.resize());
  await page.waitForFunction(
    () => document.querySelector<HTMLCanvasElement>("canvas")!.width === 1080,
  );
  assert.equal((await pixel(25, 25))[3], 0);
  assert.deepEqual(await pixel(65, 25), [16, 80, 224, 255]);
  await page.waitForTimeout(160);
  const resized = await measure();
  console.log("After resize", resized);
  if (process.env.MISHOP_BASELINE !== "1")
    assert.equal(resized.masks, 0, "Resize did not rebuild then reuse mask cache");
  await page.evaluate(() => (window as unknown as { cacheBench: Bench }).cacheBench.unmount());
  assert.equal(await canvas.count(), 0);
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
