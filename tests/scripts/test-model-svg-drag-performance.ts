/** Actual model Canvas integration including one visible surface and model
 * hit-tested perspective/mask/rectangle controls with no SVG or DOM hit boxes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const work = mkdtempSync(join(tmpdir(), "mishop-model-canvas-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args:
    process.env.MISHOP_MODEL_NO_WEBGL === "1"
      ? ["--disable-webgl"]
      : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/model-drag-performance.tsx",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    `--define:process.env.NODE_ENV=${JSON.stringify(process.env.MISHOP_MODEL_REACT_DEV === "1" ? "development" : "production")}`,
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 1200, height: 850 },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://localhost/?actual", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
  );
  await page.goto("http://localhost/?actual");
  await page.addStyleTag({
    content:
      readFileSync(join(work, "demo.css"), "utf8") +
      "#actual-model [data-editor-viewport]{position:relative;flex:1;overflow:auto;padding:50px;box-sizing:border-box;} #actual-model [data-editor-canvas-surface]{z-index:1;overflow:hidden}",
  });
  await page.addScriptTag({ path: js });
  await page.getByText("SVG", { exact: true }).click();
  const board = page.locator("#actual-model [data-editor-canvas-surface]");
  const state = async () => JSON.parse((await page.locator("#actual-state").textContent())!);
  for (const zoom of [1, 3, 5]) {
    await page.getByText(`Performance ${zoom}x`, { exact: true }).click();
    await page.waitForTimeout(400);
    const initial = await state(),
      b = (await board.boundingBox())!;
    const x = b.x + (initial.rect.left + initial.rect.width / 2) * zoom,
      y = b.y + (initial.rect.top + initial.rect.height / 2) * zoom;
    await page.mouse.move(x, y);
    await page.evaluate(() => {
      const host = document.querySelector("#actual-model [data-id='1'] svg")!;
      const first = host.firstElementChild;
      const probe = { first, changes: 0, frames: [] as number[], id: 0 };
      const mo = new MutationObserver((rs) => {
        for (const r of rs) probe.changes += r.addedNodes.length;
      });
      mo.observe(host, { childList: true, subtree: true });
      let last = performance.now();
      const tick = (t: number) => {
        probe.frames.push(t - last);
        last = t;
        probe.id = requestAnimationFrame(tick);
      };
      probe.id = requestAnimationFrame(tick);
      Reflect.set(window, "finishSvgModelPerf", () => {
        cancelAnimationFrame(probe.id);
        mo.disconnect();
        const f = probe.frames.sort((a, b) => a - b);
        return {
          changes: probe.changes,
          same: host.firstElementChild === first,
          p95: f[Math.floor(f.length * 0.95)],
          slow: f.filter((n) => n > 50).length,
        };
      });
    });
    await page.mouse.down();
    await page.evaluate(() => Reflect.get(window, "resetModelPerf")());
    const begin = Date.now();
    for (let i = 1; i <= 45; i++) await page.mouse.move(x + i * 2, y + Math.sin(i / 10) * 20);
    await page.mouse.up();
    await page.waitForTimeout(250);
    const after = await state();
    assert.ok(Math.abs(after.rect.left - initial.rect.left - Math.round(90 / zoom)) <= 1);
    const svgStats = await page.evaluate(() => Reflect.get(window, "finishSvgModelPerf")());
    assert.equal(svgStats.changes, 0, "position-only model drag must retain local SVG");
    assert.equal(svgStats.same, true);
    console.log(
      JSON.stringify({
        zoom,
        elapsed: Date.now() - begin - 250,
        stats: await page.evaluate(() => Reflect.get(window, "modelPerf")),
        final: after.rect.left,
        svg: svgStats,
      }),
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
