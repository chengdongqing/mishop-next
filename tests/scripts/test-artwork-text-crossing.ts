import assert from "node:assert/strict";
import { controlLayerFromRect, rectControlGeometry } from "render-lattice/editor";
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
    entryPoints: ["tests/scripts/fixtures/artwork-text-crossing.tsx"],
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
    viewport: { width: 1050, height: 800 },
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
  await page.locator("canvas[data-artwork-renderer=canvas]").waitFor();
  assert(
    await page.locator('[data-editor-engine-segment] input[value="canvas"]').isChecked(),
    "new design editor defaults to Canvas",
  );
  await page.locator("canvas[data-editor-controls-canvas][data-ready]").waitFor();
  assert.equal(await page.locator("[data-editor-canvas-surface] canvas").count(), 2);
  console.log("Default actual design engine: Canvas + independent Canvas controls, no menu");
  const state = () => page.evaluate(() => Reflect.get(window, "__selectionState")());
  const coords = async () => {
    const s = (await surface.boundingBox())!,
      v = (await viewport.boundingBox())!;
    return { s, v, scale: s.width / 600 };
  };
  const reset = async () => {
    await page.getByRole("button", { name: "Reset layer" }).click();
    await page.waitForFunction(() => Reflect.get(window, "__selectionState")().selected === 1);
    await page.waitForTimeout(160);
  };
  const drag = async (x: number, y: number, xx: number, yy: number) => {
    await page.mouse.move(x, y);
    await page.mouse.down();
    await page.mouse.move(xx, yy, { steps: 8 });
    await page.mouse.up();
  };
  assert.equal(await page.getByRole("button", { name: "GPU acceleration" }).count(), 0);
  assert.equal(await page.locator("[data-editor-gpu-slot]").count(), 0);
  for (const mode of ["SVG", "Canvas"]) {
    await page.getByText(mode, { exact: true }).click();
    for (const handle of ["nw", "ne", "se", "sw"] as const) {
      await reset();
      const before = (await state()).layer;
      const control = rectControlGeometry(controlLayerFromRect(before, "center"));
      const a = control.corners[handle],
        b = control.corners[({ nw: "se", ne: "sw", se: "nw", sw: "ne" } as const)[handle]];
      const { s, scale } = await coords(),
        x = s.x + a.x * scale,
        y = s.y + a.y * scale;
      const dx = (b.x - a.x) * 1.6 * scale,
        dy = (b.y - a.y) * 1.6 * scale;
      await drag(x, y, x + dx, y + dy);
      await page.waitForTimeout(180);
      const after = (await state()).layer;
      assert(
        after.width > 30 && after.height > 15,
        mode + " " + handle + " crossed size " + JSON.stringify(after),
      );
      assert(
        after.width < before.width && after.height < before.height,
        mode + " resize remains smaller after 60% crossing",
      );
      assert.equal(after.angle, before.angle);
      assert(after.fontSize > 0 && after.fontSize < before.fontSize);
      const next = rectControlGeometry(controlLayerFromRect(after, "center"));
      const center = next.center,
        oldCenter = control.center;
      assert(
        (center.x - b.x) * (oldCenter.x - b.x) + (center.y - b.y) * (oldCenter.y - b.y) < 0,
        mode + " " + handle + " center crossed anchor",
      );
    }
    console.log(mode, "actual MiShop text control crossed all four rotated corner handles");
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
