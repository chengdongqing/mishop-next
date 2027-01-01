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
    entryPoints: ["tests/scripts/fixtures/artwork-workspace-selection.tsx"],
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
  const page = await browser.newPage({ viewport: { width: 1050, height: 800 } });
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
  for (const mode of ["SVG", "Canvas", "Canvas HTML", "SVG again"]) {
    const native = mode === "Canvas";
    const canvasMode = mode.startsWith("Canvas");
    await page.getByText(canvasMode ? "Canvas" : "SVG", { exact: true }).click();
    if (mode === "Canvas HTML") {
      const before = await state();
      const canvas = page.locator("canvas[data-artwork-renderer=canvas]");
      await canvas.evaluate((el) => Reflect.set(window, "__originalCanvas", el));
      await page.getByRole("button", { name: "GPU acceleration" }).click();
      const gpu = page.getByRole("menuitem", { name: "GPU acceleration" });
      const html = page.getByRole("menuitem", { name: "Independent layer controls" });
      const labelX = async (item: typeof gpu) =>
        item.evaluate((el) => {
          const label = el.querySelector("[data-toolbar-option-label]");
          if (!label) throw new Error("No visible menu label");
          const range = document.createRange();
          range.selectNodeContents(label);
          return range.getBoundingClientRect().left;
        });
      const aligned = async () => {
        await gpu.waitFor({ state: "visible" });
        await page.waitForTimeout(250);
        const dx = Math.abs((await labelX(gpu)) - (await labelX(html)));
        assert.ok(dx < 1, "menu labels aligned: " + dx);
        for (const item of [gpu, html]) {
          const gap = await item.evaluate((el) => {
            const label = el.querySelector("[data-toolbar-option-label]")!;
            const icon = el.querySelector("[data-toolbar-option-icon=check]")!;
            const range = document.createRange();
            range.selectNodeContents(label);
            return range.getBoundingClientRect().left - icon.getBoundingClientRect().right;
          });
          assert.ok(Math.abs(gap - 8) < 1, "icon-to-label gap: " + gap);
        }
      };
      const openMenu = () => page.getByRole("button", { name: "GPU acceleration" }).click();
      assert.ok((await gpu.getAttribute("class"))?.includes("ant-dropdown-menu-item-selected"));
      assert.ok(!(await html.getAttribute("class"))?.includes("ant-dropdown-menu-item-selected"));
      await aligned(); // GPU checked only.
      await gpu.click();
      await openMenu();
      await aligned(); // Both unchecked.
      await html.click();
      await openMenu();
      await aligned(); // Independent controls checked only.
      await gpu.click();
      await openMenu();
      await aligned(); // Both checked.
      assert.ok((await gpu.getAttribute("class"))?.includes("ant-dropdown-menu-item-selected"));
      assert.ok((await html.getAttribute("class"))?.includes("ant-dropdown-menu-item-selected"));
      await openMenu();
      assert.deepEqual(await state(), before);
      assert.ok(await canvas.evaluate((el) => Reflect.get(window, "__originalCanvas") === el));
      await reset();
      await page.getByRole("button", { name: "Outside layer" }).click();
      const { s } = await coords();
      const rotate = page.locator("[data-editor-rotate]");
      const bounds = (await rotate.boundingBox())!;
      assert.ok(bounds.y + bounds.height < s.y - 48, "rotation control fully outside native pad");
      assert.ok(
        await rotate.evaluate((el) => {
          const r = el.getBoundingClientRect();
          return document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === el;
        }),
        "outside control is genuinely hittable, not clipped",
      );
      await drag(
        bounds.x + bounds.width / 2,
        bounds.y + bounds.height / 2,
        bounds.x + 50,
        bounds.y + 35,
      );
      assert.notEqual((await state()).layer.angle, 0);
      await reset();
      // Canvas body layer click/drag must still work behind transparent HTML overlay.
      const { s: art, scale } = await coords();
      await page.mouse.click(art.x + 405 * scale, art.y + 210 * scale);
      assert.equal((await state()).selected, 2);
      await page.keyboard.down("Meta");
      await page.mouse.click(art.x + 180 * scale, art.y + 40 * scale);
      await page.keyboard.up("Meta");
      assert.deepEqual((await state()).group.sort(), [1, 2], "actual modifier multi-selection");
      const group = page.locator("[data-editor-rect-control]");
      await group.waitFor();
      const groupBounds = (await group.boundingBox())!;
      const beforeGroup = (await state()).layer.left;
      await drag(
        groupBounds.x + groupBounds.width / 2,
        groupBounds.y + groupBounds.height / 2,
        groupBounds.x + groupBounds.width / 2 + 20,
        groupBounds.y + groupBounds.height / 2 + 10,
      );
      assert.notEqual((await state()).layer.left, beforeGroup, "HTML group drag applied");
      assert.deepEqual((await state()).group.sort(), [1, 2]);
      await page.getByRole("button", { name: "GPU acceleration" }).click();
      await page.getByRole("menuitem", { name: "Independent layer controls" }).click();
      assert.deepEqual((await state()).group.sort(), [1, 2], "group retained when disabling HTML");
      await page.getByRole("button", { name: "GPU acceleration" }).click();
      await page.getByRole("menuitem", { name: "Independent layer controls" }).click();
      assert.deepEqual((await state()).group.sort(), [1, 2], "group retained when enabling HTML");
      await group.waitFor();
      await reset();
    }
    if (!canvasMode)
      assert.equal(await page.getByRole("button", { name: "GPU acceleration" }).count(), 0);
    else {
      assert.equal(await page.locator("canvas[data-artwork-renderer=canvas]").count(), 1);
      assert.equal(await page.locator("svg[data-artwork-canvas]").count(), 0);
    }
    await reset();
    let { s, v, scale } = await coords();
    const blank = { x: s.x - 25, y: s.y + 150 }; // In Canvas's native 48px transparent control pad.
    assert.ok(blank.x > v.x);
    await page.mouse.click(blank.x, blank.y);
    assert.equal((await state()).selected, null, mode + " pad empty click");
    await reset();
    ({ s, v, scale } = await coords());
    await page.mouse.click(s.x + 25, s.y - 35);
    assert.equal((await state()).selected, null, mode + " top empty click");
    await reset();
    await page.getByRole("button", { name: "Edit fill" }).click();
    await page.getByRole("textbox", { name: "Layer name" }).fill("changed");
    await page.getByRole("button", { name: "Toolbar action" }).click();
    await page.getByRole("button", { name: "Right panel" }).click();
    assert.equal((await state()).selected, 1, mode + " functional UI preserved");
    await page.getByRole("button", { name: "Select group" }).click();
    assert.deepEqual((await state()).group, [1, 2]);
    await page.waitForTimeout(160);
    await page.mouse.click(blank.x, blank.y);
    assert.deepEqual((await state()).group, []);
    await page.getByRole("button", { name: "Edit detail" }).click();
    await page.waitForURL("**/artworks/42/1");
    await page.mouse.click(blank.x, blank.y);
    await page.waitForURL("**/artworks/42");
    assert.equal((await state()).selected, null);
    await reset();
    ({ s, v, scale } = await coords());
    // Begin inside the selected rect and release in workspace outside surface.
    await drag(s.x + 200 * scale, s.y + 45 * scale, s.x - 20, s.y + 80);
    let result = await state();
    assert.equal(result.selected, 1, mode + " drag selection");
    assert.notEqual(result.layer.left, 140);
    await reset();
    ({ s, v, scale } = await coords());
    // South-west resize corner; drag outside left artboard edge.
    const resize = !native
      ? (await page.locator('[data-editor-resize="sw"]').boundingBox())!
      : { x: s.x + 140 * scale - 5, y: s.y + 90 * scale - 5, width: 14, height: 14 };
    await drag(resize.x + resize.width / 2, resize.y + resize.height / 2, s.x - 30, s.y + 130);
    result = await state();
    assert.equal(result.selected, 1, mode + " resize selection");
    assert.notEqual(result.layer.width, 120, mode + " resize applied");
    await reset();
    ({ s, v, scale } = await coords());
    // The rotation handle itself starts above the artboard. This must never
    // qualify as a workspace click even if released in the pad.
    const rotation = !native
      ? (await page.locator("[data-editor-rotate]").boundingBox())!
      : { x: s.x + 200 * scale - 9, y: s.y - 28, width: 18, height: 18 };
    assert.ok(rotation.y < s.y);
    await drag(
      rotation.x + rotation.width / 2,
      rotation.y + rotation.height / 2,
      s.x + 300 * scale,
      s.y - 24,
    );
    result = await state();
    assert.equal(result.selected, 1, mode + " rotate selection");
    assert.notEqual(result.layer.angle, 0, mode + " rotate applied");
    await reset();
    ({ s, v, scale } = await coords());
    // Blank workspace gestures with drift are not clicks.
    await drag(s.x - 20, s.y + 100, s.x - 25, s.y + 150);
    assert.equal((await state()).selected, 1, mode + " no clear on workspace drag");
    await page.mouse.move(s.x - 20, s.y + 150);
    await page.mouse.down();
    await page.mouse.move(s.x - 25, s.y + 230, { steps: 4 });
    await page.mouse.move(s.x - 20, s.y + 150, { steps: 4 });
    await page.mouse.up();
    assert.equal((await state()).selected, 1, mode + " no clear after returning drag to start");
    await page.mouse.click(s.x - 20, s.y + 150);
    assert.equal((await state()).selected, null);
    if (mode === "Canvas HTML") {
      await reset();
      await page.getByRole("button", { name: "GPU acceleration" }).click();
      const html = page.getByRole("menuitem", { name: "Independent layer controls" });
      assert.ok((await html.getAttribute("class"))?.includes("ant-dropdown-menu-item-selected"));
      await html.click();
      assert.equal(await page.locator("[data-editor-rect-control]").count(), 0);
      await page.getByRole("button", { name: "GPU acceleration" }).click();
      const gpu = page.getByRole("menuitem", { name: "GPU acceleration" });
      assert.ok((await gpu.getAttribute("class"))?.includes("ant-dropdown-menu-item-selected"));
      await page.keyboard.press("Escape");
    }
    console.log(
      mode,
      "selection, multi-select, navigation, sidebars and three outside gestures passed",
    );
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
