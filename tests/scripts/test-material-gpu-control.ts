import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const work = mkdtempSync(join(tmpdir(), "mishop-material-control-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/material-gpu-control.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ viewport: { width: 920, height: 600 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent('<!doctype html><div id="app"></div>');
  await page.addStyleTag({ content: readFileSync(join(work, "demo.css"), "utf8") });
  await page.addScriptTag({ path: js });
  const a = page.locator("#editor-1"),
    b = page.locator("#editor-2");
  const switchA = a.getByRole("button", { name: "GPU acceleration" }),
    switchB = b.getByRole("button", { name: "GPU acceleration" });
  await page.waitForFunction(() => document.querySelectorAll("canvas[data-ready]").length === 3);
  const counts = () =>
    page.evaluate(
      () =>
        Reflect.get(window, "materialBackendStats") as {
          gpu: number;
          cpu: number;
          svgBlobs: number;
        },
    );
  const pixels = async (id: number, preview = false) =>
    page
      .locator(`#editor-${id} [data-${preview ? "preview" : "primary"}] canvas`)
      .evaluate((el) => {
        const canvas = el as HTMLCanvasElement;
        const bytes = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
        let value = 0,
          pixels = 0;
        for (let i = 0; i < bytes.length; i += 4) {
          if (bytes[i + 3]) pixels++;
          value =
            (value + bytes[i] * 13 + bytes[i + 1] * 7 + bytes[i + 2] * 3 + bytes[i + 3]) >>> 0;
        }
        return { value, pixels };
      });
  const samePixels = (
    actual: { value: number; pixels: number },
    expected: { value: number; pixels: number },
  ) => {
    assert.equal(actual.pixels, expected.pixels);
    // Chromium's premultiplied readback can round a handful of channels
    // between identical GPU composites; actual renderer calls are tracked separately.
    assert.ok(Math.abs(actual.value - expected.value) < 5000, "Unexpected material image change");
  };
  const segmentCenter = () =>
    a.locator("[data-editor-engine-segment]").evaluate((element) => {
      const segment = element.getBoundingClientRect();
      const header = element.closest("[data-test-header]")!.getBoundingClientRect();
      return { x: segment.x + segment.width / 2, header: header.x + header.width / 2 };
    });
  const initialCenter = await segmentCenter();
  assert.ok(
    Math.abs(initialCenter.x - initialCenter.header) < 0.5,
    "Engine selector must be centered in Canvas",
  );
  assert.equal(await switchA.getAttribute("aria-pressed"), "true");
  assert.equal(await switchB.getAttribute("aria-pressed"), "true");
  const first = await counts(),
    gpuA = await pixels(1),
    gpuPreview = await pixels(1, true),
    gpuB = await pixels(2);
  assert.ok(first.gpu >= 3 && first.cpu === 0);
  assert.ok(gpuA.pixels > 100 && gpuPreview.pixels > 100);
  await switchA.click();
  await page.getByRole("menuitem", { name: "GPU acceleration" }).click();
  await page.waitForFunction(
    (previous) => Reflect.get(window, "materialBackendStats").cpu >= previous + 2,
    first.cpu,
  );
  const off = await counts();
  assert.equal(off.gpu, first.gpu, "Switching to 2D must not draw WebGL");
  assert.equal(off.svgBlobs, 0);
  assert.equal(await switchA.getAttribute("aria-pressed"), "false");
  assert.equal(await switchB.getAttribute("aria-pressed"), "true");
  assert.notDeepEqual(await pixels(1), gpuA);
  assert.notDeepEqual(await pixels(1, true), gpuPreview);
  samePixels(await pixels(2), gpuB);
  // A separate editor keeps its GPU backend while the first is forced to 2D.
  await b.getByText("Change text").click();
  await page.waitForFunction(
    (previous) => Reflect.get(window, "materialBackendStats").gpu > previous,
    off.gpu,
  );
  const isolated = await counts();
  assert.equal(isolated.cpu, off.cpu);
  await switchA.click();
  await page.getByRole("menuitem", { name: "GPU acceleration" }).click();
  await page.waitForFunction(
    (previous) => Reflect.get(window, "materialBackendStats").gpu >= previous + 2,
    isolated.gpu,
  );
  const resumed = await counts();
  assert.equal(resumed.cpu, isolated.cpu);
  samePixels(await pixels(1), gpuA);
  samePixels(await pixels(1, true), gpuPreview);
  // SVG mode hides the comparison switch entirely, not merely disables it.
  await a.getByText("SVG", { exact: true }).click();
  await page.waitForFunction(
    () =>
      document.querySelectorAll(
        "#editor-1 [data-primary] svg[viewBox],#editor-1 [data-preview] svg[viewBox]",
      ).length === 2,
  );
  assert.equal(await switchA.count(), 0);
  assert.equal(await switchB.count(), 1);
  const svgCenter = await segmentCenter();
  assert.ok(
    Math.abs(svgCenter.x - initialCenter.x) < 0.5,
    "Hiding GPU must not move the engine selector",
  );
  assert.ok(
    Math.abs(svgCenter.x - svgCenter.header) < 0.5,
    "Engine selector must stay centered in SVG",
  );
  const svgCounts = await counts();
  assert.equal(svgCounts.gpu, resumed.gpu);
  assert.equal(svgCounts.cpu, resumed.cpu);
  await a.getByText("Canvas", { exact: true }).click();
  await page.waitForFunction(
    (previous) => Reflect.get(window, "materialBackendStats").gpu >= previous + 2,
    svgCounts.gpu,
  );
  assert.equal(await switchA.getAttribute("aria-pressed"), "true");
  assert.ok(
    Math.abs((await segmentCenter()).x - initialCenter.x) < 0.5,
    "Showing GPU must not move the engine selector",
  );
  assert.deepEqual(errors, []);
  console.log({ first, off, isolated, resumed, svgCounts, restored: await counts() });
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
