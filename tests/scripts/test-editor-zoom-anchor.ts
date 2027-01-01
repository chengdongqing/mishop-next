/** Real shared viewport and actual design/model components: zoom around current
 * visible artwork coordinate, preserve native scroll through backend toggles. */
import assert from "node:assert/strict";
import { PINCH_ZOOM_DOUBLING_PIXELS } from "../../src/customization/components/Controls/ZoomControl/zoom-geometry";
import { createRequire } from "node:module";
// vite-plus provides the same esbuild version as the CLI used by the other
// browser fixtures; its API is needed for the test-only empty layer boundary.
const require = createRequire(import.meta.url);
const { build } = createRequire(require.resolve("vite-plus"))("esbuild");
type FixturePlugin = {
  onResolve(
    options: { filter: RegExp },
    resolve: (args: {
      importer: string;
      path: string;
    }) => { path: string; namespace: string } | null,
  ): void;
  onLoad(
    options: { filter: RegExp; namespace: string },
    load: () => { contents: string; loader: string },
  ): void;
};
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";
const work = mkdtempSync(join(tmpdir(), "mishop-zoom-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const js = join(work, "demo.js");
  await build({
    entryPoints: ["tests/scripts/fixtures/editor-zoom-anchor.tsx"],
    bundle: true,
    loader: { ".svg": "dataurl" },
    platform: "browser",
    outfile: js,
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
      "process.env.NEXT_PUBLIC_DEBUG_MODE": JSON.stringify("false"),
      "process.env": "{}",
    },
    // Empty fixture artwork has no editable layers. Stub just those unused
    // descendants to avoid bundling framework server-action imports into the
    // standalone browser harness; the actual ArtworkCanvas, viewport, guides,
    // SVG/Canvas Surface and zoom controls all run unchanged.
    plugins: [
      {
        name: "empty-design-layers",
        setup(build: FixturePlugin) {
          build.onResolve(
            { filter: /^\.\/(layers\/artwork-layers|controls\/layer-control)$/ },
            (args) =>
              args.importer.endsWith("/artwork-canvas/index.tsx")
                ? { path: args.path, namespace: "empty-layer" }
                : null,
          );
          // ArtworkCanvas deselection also synchronizes the Next layer-detail
          // route. This isolated zoom harness has no router.
          build.onResolve({ filter: /^@pod\/routing\/navigation$/ }, (args) => ({
            path: args.path,
            namespace: "empty-navigation",
          }));
          build.onLoad({ filter: /.*/, namespace: "empty-navigation" }, () => ({
            contents:
              'export const useParams=()=>({});export const useLocation=()=>({pathname:"/artworks/42",search:""});export const useNavigate=()=>()=>{}',
            loader: "js",
          }));
          build.onLoad({ filter: /.*/, namespace: "empty-layer" }, () => ({
            contents: "export default function EmptyLayer(){return null}",
            loader: "js",
          }));
        },
      },
    ],
  });
  for (const mode of ["design", "model"]) {
    if (process.env.MISHOP_ZOOM_TEST_MODE && mode !== process.env.MISHOP_ZOOM_TEST_MODE) continue;
    const page = await browser.newPage({
      viewport: { width: 1300, height: 900 },
      deviceScaleFactor: 2,
    });
    const errors: string[] = [];
    page.on("pageerror", (e) => errors.push(e.message));
    await page.route("http://localhost/**", (r) =>
      r.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
    );
    await page.goto("http://localhost/" + (mode === "model" ? "?model" : ""));
    await page.addStyleTag({
      content:
        readFileSync(join(work, "demo.css"), "utf8") +
        `
    .zoom-workspace{position:relative;width:100%;height:100%;display:flex;flex-direction:column;min-height:0}
    [data-editor-viewport]{flex:1;position:relative;overflow:auto;box-sizing:border-box;padding:50px;min-height:0;min-width:0}
    [data-editor-canvas-surface]{overflow:hidden;background:white}
  `,
    });
    await page.addScriptTag({ path: js });
    const viewport = page.locator("[data-editor-viewport]");
    await viewport.waitFor();
    const measure = () =>
      viewport.evaluate((v) => {
        const a = v.querySelector("[data-editor-canvas-surface]")!,
          r = v.getBoundingClientRect(),
          s = a.getBoundingClientRect(),
          cx = r.left + v.clientLeft + v.clientWidth / 2,
          cy = r.top + v.clientTop + v.clientHeight / 2;
        return {
          x: ((cx - s.left) / s.width) * 1440,
          y: ((cy - s.top) / s.height) * 1000,
          scrollLeft: v.scrollLeft,
          scrollTop: v.scrollTop,
          width: s.width,
          height: s.height,
          viewWidth: v.clientWidth,
          viewHeight: v.clientHeight,
        };
      });
    const zoomTo = async (pct: number) => {
      await page.getByRole("button", { name: /当前缩放/ }).click();
      await page.getByRole("menuitem", { name: pct + "%", exact: true }).click();
      await page.waitForFunction(
        (pct) =>
          Math.abs(
            document.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect().width -
              (1440 * pct) / 100,
          ) < 1,
        pct,
      );
    };
    const near = (a: number, b: number, where: string) =>
      assert.ok(Math.abs(a - b) < 2, `${mode} ${where}: ${a} vs ${b}`);
    await page.waitForFunction(
      () =>
        document.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect().width < 680,
    );
    const fit = await measure();
    near(fit.x, 720, "initial fit x");
    near(fit.y, 500, "initial fit y");
    let previous = fit;
    for (const pct of [100, 150, 250]) {
      await zoomTo(pct);
      const now = await measure();
      near(now.x, previous.x, "zoom x");
      near(now.y, previous.y, "zoom y");
      previous = now;
    }
    await viewport.evaluate((v) => {
      v.scrollLeft += 180;
      v.scrollTop -= 100;
    });
    previous = await measure();
    assert.ok(Math.abs(previous.x - 720) > 40 && Math.abs(previous.y - 500) > 30);
    await zoomTo(500);
    let now = await measure();
    near(now.x, previous.x, "scrolled zoom x");
    near(now.y, previous.y, "scrolled zoom y");
    previous = now;
    await page.getByText("Canvas", { exact: true }).click();
    await page.locator("[data-editor-viewport] canvas").first().waitFor();
    now = await measure();
    near(now.x, previous.x, "switch to canvas x");
    near(now.y, previous.y, "switch to canvas y");
    for (const pct of [250, 150, 100]) {
      await zoomTo(pct);
      now = await measure();
      near(now.x, previous.x, "zoom out x");
      near(now.y, previous.y, "zoom out y");
      previous = now;
    }
    // Existing modifier+wheel zoom should use the same viewport center as the menu.
    await viewport.hover();
    await page.evaluate(() =>
      document.addEventListener(
        "wheel",
        (e) =>
          Reflect.set(window, "__lastPhysicalWheel", {
            mode: e.deltaMode,
            x: e.deltaX,
            y: e.deltaY,
            ctrl: e.ctrlKey,
            meta: e.metaKey,
          }),
        { capture: true },
      ),
    );
    await page.keyboard.down("Control");
    await page.mouse.wheel(0, -100);
    await page.keyboard.up("Control");
    // Chromium's synthesized modifier wheel can scale the requested packet
    // (macOS Chrome delivered -50 for the Playwright -100 command).
    await page.waitForFunction(() => Boolean(Reflect.get(window, "__lastPhysicalWheel")));
    const physical = await page.evaluate(() => Reflect.get(window, "__lastPhysicalWheel"));
    assert.ok(physical.ctrl && !physical.meta && physical.y < 0 && physical.mode === 0);
    await page.waitForFunction(
      ({ delta, doubling }) =>
        Math.abs(
          document.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect().width -
            1440 * Math.pow(2, -delta / doubling),
        ) < 1,
      { delta: physical.y, doubling: PINCH_ZOOM_DOUBLING_PIXELS },
    );
    now = await measure();
    near(now.x, previous.x, "modifier wheel x");
    near(now.y, previous.y, "modifier wheel y");
    await page.getByText("Resize viewport").click();
    await page.waitForFunction(
      () => document.querySelector("[data-editor-viewport]")!.clientWidth < 600,
    );
    await page.waitForTimeout(100);
    previous = await measure();
    await zoomTo(200);
    now = await measure();
    near(now.x, previous.x, "zoom after resize x");
    near(now.y, previous.y, "zoom after resize y");
    await page.getByText("SVG", { exact: true }).click();
    now = await measure();
    near(now.x, previous.x, "switch back svg x");
    near(now.y, previous.y, "switch back svg y");
    await page.keyboard.press("Control+0");
    await page.waitForFunction(
      () =>
        document.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect().width < 540,
    );
    now = await measure();
    near(now.x, 720, "final fit x");
    near(now.y, 500, "final fit y");
    // Small viewports may retain a little scroll in the fixed 50px editing gutters.
    assert.ok(now.scrollLeft < 50 && now.scrollTop < 50, JSON.stringify(now));
    // Input bursts arriving before a React commit must not use stale zoom.
    await zoomTo(100);
    const burst = (key: string, count: number) =>
      page.evaluate(
        ({ key, count }) => {
          for (let i = 0; i < count; i++)
            document.dispatchEvent(
              new KeyboardEvent("keydown", { key, ctrlKey: true, bubbles: true, cancelable: true }),
            );
        },
        { key, count },
      );
    await burst("+", 3);
    await page.getByRole("button", { name: "当前缩放 200%" }).waitFor();
    await burst("+", 10);
    await page.getByRole("button", { name: "当前缩放 500%" }).waitFor();
    await page.evaluate(() =>
      document.dispatchEvent(
        new WheelEvent("wheel", {
          ctrlKey: true,
          deltaX: 100,
          deltaY: 0,
          bubbles: true,
          cancelable: true,
        }),
      ),
    );
    await page.getByRole("button", { name: "当前缩放 500%" }).waitFor();
    await burst("-", 20);
    await page.getByRole("button", { name: "当前缩放 5%" }).waitFor();
    await page.keyboard.press("Control+0");
    await page.waitForFunction(() => {
      const v = document.querySelector("[data-editor-viewport]")!;
      const s = v.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect();
      return s.width < v.clientWidth && s.height < v.clientHeight;
    });
    for (const engine of ["SVG", "Canvas"]) {
      await page.getByText(engine, { exact: true }).click();
      if (engine === "Canvas")
        await page.locator("[data-editor-viewport] canvas").first().waitFor();
      // Browser wheel/pinch events feed one continuous exponential scale.
      // Equivalent deltas split across packets or frames must end at the
      // same zoom. Real modifier-wheel input above also exercises Chromium's
      // hardware-style event path.
      const wheel = async (
        values: number[],
        modifier: "meta" | "ctrl" | "none",
        deltaMode = 0,
        deltaX = 0,
        stagger = false,
      ) =>
        page.evaluate(
          async ({ values, modifier, deltaMode, deltaX, stagger }) => {
            const el = document.querySelector("[data-editor-viewport]")!;
            let prevented = 0;
            for (const deltaY of values) {
              if (
                !el.dispatchEvent(
                  new WheelEvent("wheel", {
                    deltaY,
                    deltaX,
                    deltaMode,
                    metaKey: modifier === "meta",
                    ctrlKey: modifier === "ctrl",
                    bubbles: true,
                    cancelable: true,
                  }),
                )
              )
                prevented++;
              if (stagger) await new Promise(requestAnimationFrame);
            }
            return prevented;
          },
          { values, modifier, deltaMode, deltaX, stagger },
        );
      const expectZoom = async (value: number) => {
        await page.waitForFunction(
          (value) =>
            Math.abs(
              document.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect()
                .width -
                1440 * value,
            ) < 1,
          value,
        );
      };
      await zoomTo(100);
      await viewport.evaluate((v) => {
        v.scrollLeft += 45;
        v.scrollTop += 40;
      });
      const wheelAnchor = await measure();
      assert.equal(await wheel([-550], "meta"), 1);
      await expectZoom(2);
      const one = await measure();
      near(one.x, wheelAnchor.x, "wheel centered x");
      near(one.y, wheelAnchor.y, "wheel centered y");
      await zoomTo(100);
      assert.equal(await wheel(Array(55).fill(-10), "meta"), 55);
      await expectZoom(2);
      near((await measure()).width, one.width, "batched wheel packet parity");
      await zoomTo(100);
      assert.equal(await wheel(Array(11).fill(-50), "meta", 0, 0, true), 11);
      await expectZoom(2);
      near((await measure()).width, one.width, "staggered wheel packet parity");
      await zoomTo(100);
      const pinchPackets = PINCH_ZOOM_DOUBLING_PIXELS / 5;
      assert.equal(await wheel(Array(pinchPackets).fill(-5), "ctrl"), pinchPackets);
      await expectZoom(2);
      await zoomTo(100);
      await wheel([-PINCH_ZOOM_DOUBLING_PIXELS], "ctrl");
      await expectZoom(2);
      await zoomTo(100);
      await wheel([-2], "meta", 1);
      await expectZoom(Math.pow(2, 32 / 550));
      await zoomTo(100);
      // Model fixture's ZoomControl receives the containing workspace size,
      // whereas design receives its inner artboard viewport size.
      const pagePixels =
        mode === "model"
          ? await page.locator(".zoom-workspace").evaluate((el) => el.clientHeight)
          : (await measure()).viewHeight;
      await wheel([-0.1], "meta", 2);
      await expectZoom(Math.pow(2, (pagePixels * 0.1) / 550));
      await zoomTo(100);
      assert.equal(await wheel([0], "ctrl", 0, 200), 0);
      assert.equal(await wheel([-5], "meta", 0, 200), 0);
      assert.equal(await wheel([-100], "none"), 0);
      await page.waitForTimeout(100);
      await expectZoom(1);
      await zoomTo(250);
      await wheel([-10000], "meta");
      await expectZoom(5);
      await wheel([55], "meta");
      await expectZoom(5 * Math.pow(2, -0.1));
      await zoomTo(5);
      await wheel([10000], "meta");
      await page.waitForTimeout(100);
      await expectZoom(0.05);
      await wheel([-55], "meta");
      await expectZoom(0.05 * Math.pow(2, 0.1));
      // Fit/menu/keyboard shortcuts supersede queued wheel animation.
      await zoomTo(100);
      await page.evaluate(() => {
        document.dispatchEvent(
          new WheelEvent("wheel", {
            ctrlKey: true,
            deltaY: -10000,
            bubbles: true,
            cancelable: true,
          }),
        );
        document.dispatchEvent(
          new KeyboardEvent("keydown", {
            ctrlKey: true,
            key: "0",
            bubbles: true,
            cancelable: true,
          }),
        );
      });
      await page.waitForTimeout(300);
      const fitAfterWheel = await measure();
      assert.ok(fitAfterWheel.width < fitAfterWheel.viewWidth);
      console.log(
        mode,
        engine,
        "wheel/pinch packet parity, delta modes, limits and center verified",
      );
      // Real key-repeat input starts frame-based fractional zoom, independent of
      // repeat cadence. Releasing Command must also stop it (macOS can swallow
      // the ordinary keyup while Command is held).
      await zoomTo(100);
      await viewport.evaluate((v) => {
        v.scrollLeft += 60;
        v.scrollTop += 45;
      });
      const holdAnchor = await measure();
      await page.keyboard.down("Meta");
      await page.keyboard.down("=");
      await page.getByRole("button", { name: "当前缩放 120%" }).waitFor();
      await page.keyboard.down("=");
      const samples = await page.evaluate(async () => {
        const frames: number[] = [];
        const start = performance.now();
        do {
          await new Promise(requestAnimationFrame);
          frames.push(
            document.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect().width,
          );
        } while (performance.now() - start < 600);
        return frames;
      });
      await page.keyboard.up("Meta");
      await page.keyboard.up("=");
      const held = await measure();
      assert.ok(new Set(samples).size > 7, JSON.stringify(samples));
      assert.ok(held.width > 1440 * 1.4, JSON.stringify(held));
      assert.ok(
        samples.every((v, i) => i === 0 || v >= samples[i - 1]),
        JSON.stringify(samples),
      );
      assert.ok(
        Math.abs(held.x - holdAnchor.x) < 8 && Math.abs(held.y - holdAnchor.y) < 8,
        JSON.stringify({ held, holdAnchor }),
      );
      await page.waitForTimeout(150);
      assert.equal((await measure()).width, held.width);
      await page.keyboard.down("Control");
      await page.keyboard.down("-");
      await page.keyboard.down("-");
      await page.waitForTimeout(450);
      await page.keyboard.up("-");
      await page.keyboard.up("Control");
      const shrunk = await measure();
      assert.ok(shrunk.width < held.width * 0.85);
      await page.waitForTimeout(150);
      assert.equal((await measure()).width, shrunk.width);
      console.log(mode, engine, "held zoom frame samples", new Set(samples).size, {
        anchorError: [held.x - holdAnchor.x, held.y - holdAnchor.y],
      });
    }
    assert.deepEqual(errors, []);
    console.log(
      mode,
      "editor center preserved across repeated zoom, user scroll, both engines, resize and fit",
      { initial: fit, final: now },
    );
    await page.close();
  }
  const portrait = await browser.newPage({ viewport: { width: 1300, height: 900 } });
  await portrait.route("http://localhost/**", (r) =>
    r.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
  );
  await portrait.goto("http://localhost/?portrait");
  await portrait.addStyleTag({
    content:
      readFileSync(join(work, "demo.css"), "utf8") +
      ".zoom-workspace{position:relative;width:100%;height:100%;display:flex;flex-direction:column;min-height:0}[data-editor-viewport]{flex:1;position:relative;overflow:auto;padding:50px;box-sizing:border-box;min-height:0;min-width:0}",
  });
  await portrait.addScriptTag({ path: js });
  const portraitFit = () =>
    portrait.waitForFunction(() => {
      const view = document.querySelector("[data-editor-viewport]");
      if (!view) return false;
      const surface = view.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect();
      return (
        surface.height > 0 &&
        surface.height <= view.clientHeight * 0.8 + 1 &&
        surface.width <= view.clientWidth * 0.8 + 1
      );
    });
  await portraitFit();
  await portrait.getByRole("button", { name: /当前缩放/ }).click();
  await portrait.getByRole("menuitem", { name: "100%", exact: true }).click();
  await portrait.getByRole("button", { name: "当前缩放 100%" }).waitFor();
  await portrait.keyboard.press("Control+0");
  await portraitFit();
  console.log("Portrait artwork initial and explicit fit constrain both axes");
  await portrait.close();
  for (const mode of ["design", "model"]) {
    const huge = await browser.newPage({ viewport: { width: 1300, height: 900 } });
    await huge.route("http://localhost/**", (r) =>
      r.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
    );
    await huge.goto("http://localhost/?huge" + (mode === "model" ? "&model" : ""));
    await huge.addStyleTag({
      content:
        readFileSync(join(work, "demo.css"), "utf8") +
        ".zoom-workspace{position:relative;width:100%;height:100%;display:flex;flex-direction:column;min-height:0}[data-editor-viewport]{flex:1;position:relative;overflow:auto;padding:50px;box-sizing:border-box;min-height:0;min-width:0}",
    });
    await huge.addScriptTag({ path: js });
    const board = huge.locator("[data-editor-canvas-surface]");
    await huge.waitForFunction(() => {
      const w = document
        .querySelector("[data-editor-canvas-surface]")
        ?.getBoundingClientRect().width;
      return w && w < 800;
    });
    for (const engine of ["SVG", "Canvas"]) {
      await huge.getByText(engine, { exact: true }).click();
      await huge.keyboard.press("Control+0");
      await huge.waitForFunction(() => {
        const w = document
          .querySelector("[data-editor-canvas-surface]")!
          .getBoundingClientRect().width;
        return w > 0 && w < 800;
      });
      const before = (await board.boundingBox())!.width;
      assert.ok(before / 16000 < 0.05);
      const wheel = (deltaY: number) =>
        huge.evaluate(
          (deltaY) =>
            document.dispatchEvent(
              new WheelEvent("wheel", { deltaY, metaKey: true, cancelable: true, bubbles: true }),
            ),
          deltaY,
        );
      await wheel(100);
      await huge.waitForTimeout(100);
      assert.equal((await board.boundingBox())!.width, before);
      await wheel(-55);
      await huge.waitForFunction(
        (before) =>
          Math.abs(
            document.querySelector("[data-editor-canvas-surface]")!.getBoundingClientRect().width -
              before * Math.pow(2, 0.1),
          ) < 1,
        before,
      );
      const after = (await board.boundingBox())!.width;
      assert.ok(after > before && after / 16000 < 0.05);
      console.log(
        mode,
        engine,
        "below-5% fit wheel remained continuous",
        before / 16000,
        after / 16000,
      );
    }
    await huge.close();
  }
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
