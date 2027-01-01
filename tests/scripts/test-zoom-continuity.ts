import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";
const require = createRequire(import.meta.url),
  { build } = createRequire(require.resolve("vite-plus"))("esbuild");
const tailwind = require("@tailwindcss/postcss"),
  postcss = createRequire(require.resolve("@tailwindcss/postcss"))("postcss");
const work = mkdtempSync(join(tmpdir(), "mishop-selection-"));
type Plugin = {
  onResolve(
    options: { filter: RegExp },
    resolve: (args: {
      path: string;
      importer: string;
    }) => { path: string; namespace: string } | null,
  ): void;
  onLoad(
    options: { filter: RegExp; namespace: string },
    load: (args: { path: string }) => { contents: string; loader: string; resolveDir: string },
  ): void;
};
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const js = join(work, "demo.js");
  await build({
    entryPoints: [
      process.env.MISHOP_ZOOM_MODE === "model"
        ? "tests/scripts/fixtures/model-drag-performance.tsx"
        : "tests/scripts/fixtures/artwork-drag-performance.tsx",
    ],
    bundle: true,
    platform: "browser",
    loader: { ".svg": "dataurl" },
    outfile: js,
    logOverride: { "import-is-undefined": "silent" },
    define: { "process.env.NODE_ENV": JSON.stringify("production"), "process.env": "{}" },
    plugins: [
      {
        name: "isolated-navigation",
        setup(b: Plugin) {
          b.onResolve({ filter: /^(@pod\/routing\/navigation|\.\/rpc-actions)$/ }, (args) => ({
            path: args.path,
            namespace: "fixture-stub",
          }));
          b.onLoad({ filter: /.*/, namespace: "fixture-stub" }, (args) => ({
            loader: "js",
            resolveDir: process.cwd(),
            contents: args.path.endsWith("navigation")
              ? `
    import {useSyncExternalStore} from "react";
    function subscribe(cb){window.addEventListener("fixture-navigation",cb);return ()=>window.removeEventListener("fixture-navigation",cb)}
    function read(){return location.pathname}
    export function useLocation(){return {pathname:useSyncExternalStore(subscribe,read),search:location.search}}
    export function useParams(){const pathname=useLocation().pathname;return {artworkId:"42",layerId:pathname.match(/artworks\\/42\\/(\\d+)/)?.[1]}}
    export function useNavigate(){return (to)=>{history.replaceState(null,"",to);window.dispatchEvent(new Event("fixture-navigation"))}}
    export const Link=()=>null;
    `
              : "export {}",
          }));
        },
      },
    ],
  });
  const globalPath = "src/app/globals.css",
    globalCss = await postcss([tailwind({ base: process.cwd(), optimize: false })]).process(
      readFileSync(globalPath, "utf8"),
      { from: globalPath },
    );
  const page = await browser.newPage({
    viewport: { width: 1360, height: 900 },
    deviceScaleFactor: 2,
  });
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://localhost/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html data-mishop-admin-theme="light" data-mishop-admin-scope="editor"><div id="app"></div></html>',
    }),
  );
  await page.goto(
    process.env.MISHOP_ZOOM_MODE === "model"
      ? "http://localhost/?actual&zoom"
      : "http://localhost/artworks/42?zoom",
  );
  await page.addStyleTag({
    content:
      globalCss.css +
      "\n" +
      readFileSync("src/styles/admin-appearance.css", "utf8") +
      "\n" +
      readFileSync("src/customization/styles/native-admin.css", "utf8") +
      "\n" +
      readFileSync(join(work, "demo.css"), "utf8"),
  });
  await page.addScriptTag({ path: js });
  const model = process.env.MISHOP_ZOOM_MODE === "model";
  const viewport = page.locator("[data-editor-viewport]");
  await viewport.waitFor();
  await page.getByText("Canvas", { exact: true }).click();
  const menu = () => page.getByRole("button", { name: "GPU acceleration" }).click();
  const modes = process.env.MISHOP_ZOOM_CONTROLS?.split(",") ?? ["inline", "html", "overlay"];
  let previous = "inline";
  for (const mode of modes) {
    if (mode !== previous) {
      await menu();
      await page
        .getByRole("menuitem", {
          name:
            mode === "html"
              ? "HTML Control Layer"
              : mode === "overlay"
                ? "Canvas Control Layer"
                : previous === "html"
                  ? "HTML Control Layer"
                  : "Canvas Control Layer",
        })
        .click();
      previous = mode;
    }
    await page.getByText(model ? "Performance 3x" : "Start 1 3x", { exact: true }).click();
    await page.waitForTimeout(500);
    await viewport.evaluate((el) => {
      const s = el.querySelector<HTMLElement>("[data-editor-canvas-surface]")!,
        r = s.getBoundingClientRect(),
        v = el.getBoundingClientRect();
      el.scrollLeft += r.x + r.width / 2 - v.x - el.clientWidth / 2;
      el.scrollTop += r.y + r.height / 2 - v.y - el.clientHeight / 2;
    });
    await page.waitForTimeout(500);
    const report = await page.evaluate(
      async ({ model }) => {
        const vp = document.querySelector<HTMLElement>("[data-editor-viewport]")!,
          board = vp.querySelector<HTMLElement>("[data-editor-canvas-surface]")!;
        const canvas = () =>
          vp.querySelector<HTMLCanvasElement>(
            model ? "canvas[data-model-composition-canvas]" : "canvas[data-artwork-canvas]",
          )!;
        const samples: {
          dt: number;
          zoom: number;
          coverage: number;
          blank: number;
          sampled: number;
          overlayReady: boolean;
        }[] = [];
        let prev = performance.now(),
          finished = false,
          raf = 0;
        const sample = () => {
          const now = performance.now(),
            dt = now - prev;
          prev = now;
          const v = vp.getBoundingClientRect(),
            b = board.getBoundingClientRect(),
            c = canvas(),
            r = c.getBoundingClientRect(),
            ctx = c.getContext("2d")!;
          const left = Math.max(v.left + vp.clientLeft, b.left),
            top = Math.max(v.top + vp.clientTop, b.top),
            right = Math.min(v.left + vp.clientLeft + vp.clientWidth, b.right),
            bottom = Math.min(v.top + vp.clientTop + vp.clientHeight, b.bottom);
          const total = Math.max(1, (right - left) * (bottom - top));
          const preview = vp.querySelector<HTMLCanvasElement>("canvas[data-editor-zoom-preview]");
          const covered = preview
            ? total
            : Math.max(0, Math.min(right, r.right) - Math.max(left, r.left)) *
              Math.max(0, Math.min(bottom, r.bottom) - Math.max(top, r.top));
          let blank = 0,
            sampled = 0;
          if (right > left && bottom > top)
            for (const [fx, fy] of [
              [0.12, 0.12],
              [0.88, 0.12],
              [0.5, 0.5],
              [0.12, 0.88],
              [0.88, 0.88],
            ]) {
              const x = left + (right - left) * fx,
                y = top + (bottom - top) * fy;
              sampled++;
              if (x < r.left || x >= r.right || y < r.top || y >= r.bottom) {
                if (preview) {
                  const pr = preview.getBoundingClientRect();
                  const px = Math.floor(((x - pr.left) * preview.width) / pr.width),
                    py = Math.floor(((y - pr.top) * preview.height) / pr.height);
                  if (
                    px < 0 ||
                    py < 0 ||
                    px >= preview.width ||
                    py >= preview.height ||
                    preview.getContext("2d")!.getImageData(px, py, 1, 1).data[3] === 0
                  )
                    blank++;
                } else blank++;
                continue;
              }
              const px = Math.floor(((x - r.left) * c.width) / r.width),
                py = Math.floor(((y - r.top) * c.height) / r.height);
              if (ctx.getImageData(px, py, 1, 1).data[3] === 0) blank++;
            }
          const overlay = vp.querySelector<HTMLCanvasElement>(
            "canvas[data-editor-controls-canvas]",
          );
          samples.push({
            dt,
            zoom: b.width / (model ? 210 : 1000),
            coverage: covered / total,
            blank,
            sampled,
            overlayReady: !overlay || overlay.dataset.ready === "true",
          });
          if (!finished) raf = requestAnimationFrame(() => setTimeout(sample, 0));
        };
        raf = requestAnimationFrame(() => setTimeout(sample, 0));
        // Actual ZoomControl consumes these trackpad wheel/pinch packets and
        // repeated Command +/− key events via its production listeners.
        const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
        const wheel = async (direction: number, ctrlKey: boolean) => {
          for (let i = 0; i < 12; i++) {
            document.dispatchEvent(
              new WheelEvent("wheel", {
                deltaY: direction * 25,
                ctrlKey,
                metaKey: !ctrlKey,
                cancelable: true,
                bubbles: true,
              }),
            );
            await wait(16);
          }
        };
        await wheel(-1, false);
        await wheel(1, true);
        document.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "=",
            metaKey: true,
            repeat: true,
            cancelable: true,
            bubbles: true,
          }),
        );
        await wait(500);
        document.dispatchEvent(
          new KeyboardEvent("keyup", { key: "=", metaKey: true, bubbles: true }),
        );
        document.dispatchEvent(
          new KeyboardEvent("keydown", {
            key: "-",
            metaKey: true,
            repeat: true,
            cancelable: true,
            bubbles: true,
          }),
        );
        await wait(500);
        document.dispatchEvent(
          new KeyboardEvent("keyup", { key: "-", metaKey: true, bubbles: true }),
        );
        await wait(350);
        finished = true;
        cancelAnimationFrame(raf);
        return samples;
      },
      { model },
    );
    const moving = report.filter((p, i) => i && Math.abs(p.zoom - report[i - 1].zoom) > 1e-5),
      delays = moving.map((p) => p.dt).sort((a, b) => a - b);
    const summary = {
      mode,
      model,
      total: report.length,
      moving: moving.length,
      blankFrames: report.filter((p) => p.blank > 0).length,
      coverageMin: Math.min(...report.map((p) => p.coverage)),
      movingP95: delays[Math.floor(delays.length * 0.95)],
      movingMax: Math.max(...delays),
      scaleRange: [Math.min(...report.map((p) => p.zoom)), Math.max(...report.map((p) => p.zoom))],
    };
    console.log(JSON.stringify(summary));
    if (process.env.MISHOP_ZOOM_ASSERT === "1") {
      assert.ok(summary.blankFrames === 0, "visible frame flashes");
      assert.ok(summary.coverageMin > 0.98, "viewport raster coverage");
      assert.ok(moving.length > 10, "continuous zoom frames");
    }
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
