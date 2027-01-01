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
    entryPoints: ["tests/scripts/fixtures/artwork-drag-performance.tsx"],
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
  await page.goto("http://localhost/artworks/42");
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
  const surface = page.locator("[data-editor-canvas-surface]"),
    viewport = page.locator("[data-editor-viewport]");
  await surface.waitFor();
  const stats = () => page.evaluate(() => Reflect.get(window, "dragPerformanceStats"));
  const read = () => page.evaluate(() => Reflect.get(window, "__selectionState")());
  const menu = () => page.getByRole("button", { name: "GPU acceleration" }).click();
  await page.getByText("Canvas", { exact: true }).click();
  const cases = process.env.MISHOP_PERF_CASES?.split(",") ?? [
    "1:1:inline:gpu",
    "1:3:inline:gpu",
    "1:5:inline:gpu",
    "2:5:inline:gpu",
    "1:5:html:gpu",
    "1:5:overlay:gpu",
    "1:5:inline:cpu",
  ];
  let mode = "inline",
    gpu = true;
  const reports = [];
  for (const item of cases) {
    const [rawId, rawZoom, nextMode, backend] = item.split(":");
    const id = Number(rawId),
      zoom = Number(rawZoom);
    if (gpu !== (backend === "gpu")) {
      await menu();
      await page.getByRole("menuitem", { name: "GPU acceleration" }).click();
      gpu = backend === "gpu";
    }
    if (nextMode !== mode) {
      await menu();
      const name =
        nextMode === "html"
          ? "HTML Control Layer"
          : nextMode === "overlay"
            ? "Canvas Control Layer"
            : mode === "html"
              ? "HTML Control Layer"
              : "Canvas Control Layer";
      await page.getByRole("menuitem", { name }).click();
      mode = nextMode;
    }
    await page.getByText(`Start ${id} ${zoom}x`, { exact: true }).click();
    await page.waitForTimeout(350);
    const initial = (await read()).layers[id - 1];
    const lx = initial.left + (id === 2 ? initial.width / 2 : 0),
      ly = initial.top + (id === 2 ? initial.height / 2 : 0);
    await viewport.evaluate(
      (el, { x, y, z }) => {
        const board = el.querySelector<HTMLElement>("[data-editor-canvas-surface]")!,
          r = board.getBoundingClientRect(),
          v = el.getBoundingClientRect();
        el.scrollLeft += r.x + x * z - v.x - el.clientWidth / 2;
        el.scrollTop += r.y + y * z - v.y - el.clientHeight / 2;
      },
      { x: lx, y: ly, z: zoom },
    );
    await page.waitForTimeout(450);
    const box = (await surface.boundingBox())!,
      v = (await viewport.boundingBox())!;
    const x = box.x + lx * zoom,
      y = box.y + ly * zoom;
    assert.ok(
      x > v.x + 40 && x < v.x + v.width - 40 && y > v.y + 40 && y < v.y + v.height - 40,
      item + " start visible",
    );
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.evaluate(() => Reflect.get(window, "resetDragPerformanceStats")());
    const begin = Date.now();
    // Sustained discrete pointer samples, constant trajectory across render modes.
    for (let i = 1; i <= 45; i++) await page.mouse.move(x + i * 2.4, y + Math.sin(i / 10) * 30);
    await page.mouse.up();
    await page.waitForTimeout(300);
    const result = (await read()).layers[id - 1];
    const expected = initial.left + Math.round(108 / zoom);
    assert.ok(
      Math.abs(result.left - expected) <= 1,
      item + " final x " + result.left + " expected " + expected,
    );
    const report = {
      item,
      elapsed: Date.now() - begin - 300,
      stats: await stats(),
      backing: await page.locator("canvas[data-artwork-canvas]").evaluate((el) => ({
        w: (el as HTMLCanvasElement).width,
        h: (el as HTMLCanvasElement).height,
        cssW: (el as HTMLCanvasElement).clientWidth,
        ratio: (el as HTMLCanvasElement).width / (el as HTMLCanvasElement).clientWidth,
      })),
      final: result.left,
    };
    reports.push(report);
    console.log(JSON.stringify(report));
    await page.getByText("Undo", { exact: true }).click();
    await page.waitForTimeout(100);
    assert.equal((await read()).layers[id - 1].left, initial.left, item + " undo");
    await page.getByText("Redo", { exact: true }).click();
    await page.waitForTimeout(100);
    assert.equal((await read()).layers[id - 1].left, result.left, item + " redo");
  }
  assert.deepEqual(errors, []);
  console.log("Drag performance cases", reports.length);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
