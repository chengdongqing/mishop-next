import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdirSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { join } from "node:path";
import { tmpdir } from "node:os";
import { chromium } from "playwright-core";
import mysql from "mysql2/promise";
import type { IArtwork } from "@pod/types/artwork";
const require = createRequire(import.meta.url),
  { build } = createRequire(require.resolve("vite-plus"))("esbuild");
const tailwind = require("@tailwindcss/postcss"),
  postcss = createRequire(require.resolve("@tailwindcss/postcss"))("postcss");
const work = mkdtempSync(join(tmpdir(), "mishop-selection-"));
const legacyMaterial = process.env.MISHOP_SVG_LEGACY_MATERIAL === "1";
const baseline = process.env.MISHOP_SVG_PERF_BASELINE === "1" || legacyMaterial;
const replay = process.env.MISHOP_REPLAY_ARTWORK === "928";
async function readReplay() {
  if (!replay) return undefined;
  process.loadEnvFile(".env.local");
  const db = await mysql.createConnection({ uri: process.env.DATABASE_URL! });
  try {
    const [results] = await db.execute<mysql.RowDataPacket[]>(
      "SELECT payload FROM customization_records WHERE collection=? AND id=?",
      ["custom_template", 928],
    );
    if (!results[0]) throw Error("Approved artwork 928 unavailable");
    const art: IArtwork =
      typeof results[0].payload === "string" ? JSON.parse(results[0].payload) : results[0].payload;
    // Material replay contains precise authored geometry and only media that
    // actually belong to these layers. Never fetch remote URLs or write a DB.
    const cache = new Map<string, string>();
    async function localMedia(value: unknown): Promise<unknown> {
      if (typeof value === "string") {
        const id = /^\/api\/customization\/(?:v1\/assets|media)\/([A-Za-z0-9_-]{1,128})$/.exec(
          value,
        )?.[1];
        if (!id) return value;
        if (cache.has(id)) return cache.get(id)!;
        const [media] = await db.execute<mysql.RowDataPacket[]>(
          "SELECT mime,bytes FROM customization_media WHERE media_key=?",
          [id],
        );
        if (!media[0]) throw Error("Referenced design media absent");
        const uri = `data:${media[0].mime};base64,${Buffer.from(media[0].bytes).toString("base64")}`;
        cache.set(id, uri);
        return uri;
      }
      if (Array.isArray(value)) return Promise.all(value.map(localMedia));
      if (value && typeof value === "object")
        return Object.fromEntries(
          await Promise.all(
            Object.entries(value).map(async ([key, item]) => [key, await localMedia(item)]),
          ),
        );
      return value;
    }
    // No archive/export, user credentials, or unrelated records. In-memory
    // replay is bundled into the existing temporary directory (removed below).
    return JSON.stringify({
      ...art,
      id: 928,
      clipart_categories: [],
      plan_config: art.plan_config ?? {},
      templates: await Promise.all(
        art.templates.map(async (t) => ({
          ...t,
          thumb_image: undefined,
          thumb_image_url: undefined,
          layers: await localMedia(t.layers),
        })),
      ),
    });
  } finally {
    await db.end();
  }
}
const replayDocument = await readReplay();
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
    entryPoints: ["tests/scripts/fixtures/artwork-svg-drag-performance.tsx"],
    bundle: true,
    platform: "browser",
    loader: { ".svg": "dataurl" },
    outfile: js,
    logOverride: { "import-is-undefined": "silent" },
    define: {
      "process.env.NODE_ENV": JSON.stringify("production"),
      "process.env": "{}",
      __REPLAY_GUIDES__: JSON.stringify(process.env.MISHOP_REPLAY_GUIDES === "1"),
      __REPLAY_ARTWORK__:
        replayDocument === undefined ? "undefined" : JSON.stringify(replayDocument),
    },
    plugins: [
      {
        name: "legacy-svg-baseline",
        setup(b: Plugin) {
          if (baseline)
            b.onResolve({ filter: /^@pod\/rendering\/mishop-adapter\/svg-layer$/ }, () => ({
              path: join(
                process.cwd(),
                legacyMaterial
                  ? "tests/scripts/fixtures/legacy-rendering/svg-layer-before-library.tsx"
                  : "tests/scripts/fixtures/legacy-rendering/svg-layer-before-retained.tsx",
              ),
              namespace: "file",
            }));
        },
      },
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
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error("Browser error:", e.message);
  });
  await page.route("http://localhost/**", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html data-mishop-admin-theme="light" data-mishop-admin-scope="editor"><div id="app"></div></html>',
    }),
  );
  await page.goto("http://localhost/artworks/" + (replay ? "928" : "42"));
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
  await page.getByText("SVG", { exact: true }).click();
  const cases =
    process.env.MISHOP_SVG_PERF_CASES?.split(",") ??
    (replay
      ? ["2:1:selected", "2:3:selected", "2:5:selected", "102:5:selected", "402:5:selected"]
      : [
          "1:1:selected",
          "1:3:selected",
          "1:5:selected",
          "2:5:selected",
          "11:3:selected",
          "1:3:unselected",
        ]);

  const reports = [];
  for (const item of cases) {
    const [rawId, rawZoom, selection] = item.split(":");
    const id = Number(rawId),
      zoom = Number(rawZoom);
    await page.getByText(`Start ${id} ${zoom}x`, { exact: true }).click();
    if (selection === "unselected") await page.getByText("Deselect", { exact: true }).click();
    await page.waitForTimeout(350);
    const initial = (await read()).layers.find((l: { id: number }) => l.id === id)!;
    const lx = initial.left + (initial.originX === "center" ? 0 : initial.width / 2),
      ly = initial.top + (initial.originY === "center" ? 0 : initial.height / 2);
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
    const layerNode = page
      .locator(`[data-editor-canvas-surface] [data-renderlattice-layer="${id}"]`)
      .first();
    await layerNode.waitFor();
    await page.evaluate(
      ({ id }) => {
        const host = document.querySelector(
          `[data-editor-canvas-surface] [data-renderlattice-layer="${id}"]`,
        )!;
        Reflect.set(window, "svgDragNode", host.firstElementChild);
        Reflect.set(window, "svgDragNodeCount", host.querySelectorAll("*").length);
      },
      { id },
    );
    if (process.env.MISHOP_SVG_CSS_COMPOSITE === "1")
      await page.evaluate((id) => {
        const host = document.querySelector<SVGGElement>(
          `[data-editor-canvas-surface] [data-renderlattice-layer="${id}"]`,
        )!;
        const sync = () => {
          const match = /translate\(([-.\d]+) ([-.\d]+)\)/.exec(
            host.getAttribute("transform") ?? "",
          );
          if (!match) return;
          host.style.transform = `translate(${match[1]}px,${match[2]}px)`;
          host.style.transformOrigin = "0 0";
          host.style.willChange = "transform";
        };
        const observer = new MutationObserver(sync);
        observer.observe(host, { attributes: true, attributeFilter: ["transform"] });
        sync();
        Reflect.set(window, "cssCompositeObserver", observer);
      }, id);
    if (process.env.MISHOP_SVG_STATIC_COMPOSITE === "1")
      await page.evaluate(() => {
        for (const host of document.querySelectorAll<SVGGElement>(
          "[data-editor-canvas-surface] [data-renderlattice-layer]",
        )) {
          const m = /translate\(([-.\d]+) ([-.\d]+)\)/.exec(host.getAttribute("transform") ?? "");
          if (m && host.querySelector("filter")) {
            host.style.transform = `translate(${m[1]}px,${m[2]}px)`;
            host.style.transformOrigin = "0 0";
            host.style.willChange = "transform";
          }
        }
      });
    await page.evaluate(() => Reflect.get(window, "resetDragPerformanceStats")());
    await page.mouse.down();
    await page.evaluate(() => Reflect.get(window, "startSvgDragTiming")());
    const begin = Date.now();
    // Sustained discrete pointer samples, constant trajectory across render modes.
    for (let i = 1; i <= 45; i++) await page.mouse.move(x + i * 2.4, y + Math.sin(i / 10) * 30);
    await page.mouse.up();
    const timing = await page.evaluate(() => Reflect.get(window, "stopSvgDragTiming")());
    if (process.env.MISHOP_SVG_CSS_COMPOSITE === "1")
      await page.evaluate(() => Reflect.get(window, "cssCompositeObserver")?.disconnect());
    await page.waitForTimeout(300);
    const result = (await read()).layers.find((l: { id: number }) => l.id === id)!;
    const expected = initial.left + Math.round(108 / zoom);
    assert.ok(
      Math.abs(result.left - expected) <= 1,
      item + " final x " + result.left + " expected " + expected,
    );
    const report = {
      item,
      elapsed: Date.now() - begin - 300,
      timing,
      stats: await stats(),
      retained: await page.evaluate(
        ({ id }) => {
          const host = document.querySelector(
            `[data-editor-canvas-surface] [data-renderlattice-layer="${id}"]`,
          )!;
          return {
            same: host.firstElementChild === Reflect.get(window, "svgDragNode"),
            before: Reflect.get(window, "svgDragNodeCount"),
            after: host.querySelectorAll("*").length,
            transform: host.getAttribute("transform"),
          };
        },
        { id },
      ),
      selected: (await read()).selected,
      final: result.left,
    };
    reports.push(report);
    if (!baseline) {
      assert.ok(report.retained.same, item + " SVG subtree rebuilt while translating");
      assert.equal(
        report.stats.editorSvgReplacements,
        0,
        item + " redundant editor SVG replacement",
      );
      if (!replay) {
        assert.equal(report.stats.svgPrepared, 0, item + " unnecessary SVG prepare");
        assert.equal(report.stats.svgFilterCreated, 0, item + " unnecessary filter creation");
        assert.equal(report.stats.svgReplacements, 0, item + " unnecessary DOM replacement");
      }
      assert.equal(report.selected, id, item + " selection");
    }
    const pixels = await page.evaluate((id) => Reflect.get(window, "svgPixelProof")(id), id);
    if (!replay) assert.ok(pixels.visible > 100, item + " invisible SVG layer");
    if (!legacyMaterial)
      assert.ok(
        pixels.mean < 0.02,
        item + " moved SVG pixels diverged from direct authored renderer " + JSON.stringify(pixels),
      );
    console.log(JSON.stringify({ ...report, pixels }));
    if (replay && process.env.MISHOP_REPLAY_SCREENSHOTS) {
      const dir = process.env.MISHOP_REPLAY_SCREENSHOTS;
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      await viewport.screenshot({
        path: join(dir, "wallet-928-" + item.replaceAll(":", "-") + ".png"),
      });
    }
    await page.getByText("Undo", { exact: true }).click();
    await page.waitForTimeout(100);
    assert.equal(
      (await read()).layers.find((l: { id: number }) => l.id === id)!.left,
      initial.left,
      item + " undo",
    );
    await page.getByText("Redo", { exact: true }).click();
    await page.waitForTimeout(100);
    assert.equal(
      (await read()).layers.find((l: { id: number }) => l.id === id)!.left,
      result.left,
      item + " redo",
    );
  }
  if (!baseline && !replay) {
    await page.getByText("Start 1 1x", { exact: true }).click();
    await page.waitForTimeout(250);
    const before = await page.evaluate(() => Reflect.get(window, "svgPixelProof")(1));
    await page.evaluate(() =>
      Reflect.set(
        window,
        "oldMaterialNode",
        document.querySelector('[data-renderlattice-layer="1"]')?.firstElementChild,
      ),
    );
    await page.getByText("Edit material color", { exact: true }).click();
    await page.waitForFunction(
      () =>
        document.querySelector('[data-renderlattice-layer="1"]')?.firstElementChild !==
        Reflect.get(window, "oldMaterialNode"),
    );
    const after = await page.evaluate(() => Reflect.get(window, "svgPixelProof")(1));
    assert.notEqual(
      after.hash,
      before.hash,
      "changing authored material must rebuild and visibly change",
    );
    assert.ok(after.mean < 0.02, "changed material must match direct SVG exporter");
  }
  if (replay) {
    await page.getByText("Start 2 1x", { exact: true }).click();
    await page.waitForTimeout(350);
    const viewportBox = (await viewport.boundingBox())!;
    await page.mouse.move(
      viewportBox.x + viewportBox.width / 2,
      viewportBox.y + viewportBox.height / 2,
    );
    await page.evaluate(() => {
      Reflect.get(window, "resetDragPerformanceStats")();
      Reflect.get(window, "startSvgDragTiming")();
      const svg = document.querySelector("svg[data-artwork-canvas]")!;
      const probe = { exact: 0, transforms: 0 };
      const m = new MutationObserver((records) => {
        for (const r of records) {
          if (r.attributeName === "viewBox") probe.exact++;
          if (r.attributeName === "style") probe.transforms++;
        }
      });
      m.observe(svg, { attributes: true, attributeFilter: ["viewBox", "style"] });
      Reflect.set(window, "stopViewportProbe", () => {
        m.disconnect();
        return probe;
      });
    });
    await page.keyboard.down("Control");
    for (let i = 0; i < 45; i++) await page.mouse.wheel(0, -120);
    await page.keyboard.up("Control");
    await page.waitForTimeout(200);
    const timing = await page.evaluate(() => Reflect.get(window, "stopSvgDragTiming")());
    const zoomState = await read();
    const bounds = await surface.locator("svg[data-artwork-canvas]").evaluate((svg) => ({
      viewBox: svg.getAttribute("viewBox"),
      w: svg.getBoundingClientRect().width,
      h: svg.getBoundingClientRect().height,
    }));
    console.log(
      "REAL_ZOOM_928",
      JSON.stringify({
        zoom: zoomState.zoom,
        timing,
        stats: await stats(),
        bounds,
        viewportUpdates: await page.evaluate(() => Reflect.get(window, "stopViewportProbe")()),
      }),
    );
    assert.ok(zoomState.zoom >= 4.8, "Continuous Ctrl-wheel did not reach 5x");
  }
  await page.evaluate(() => {
    const v = document.querySelector<HTMLElement>("[data-editor-viewport]")!;
    const proof = { sampled: 0, blank: 0, snapshots: 0, frame: 0 };
    const tick = () => {
      proof.sampled++;
      const snapshot = v.querySelector<HTMLElement>("[data-renderlattice-transition]");
      if (snapshot && getComputedStyle(snapshot).opacity !== "0") proof.snapshots++;
      else {
        const canvas = v.querySelector<HTMLElement>("canvas[data-artwork-canvas][data-ready]");
        const svg = v.querySelector<SVGSVGElement>("svg[data-artwork-canvas]");
        const layers = svg
          ? [...svg.querySelectorAll("[data-renderlattice-layer],[data-renderlattice-auxiliary]")]
          : [];
        const ready =
          canvas ||
          (layers.length > 0 &&
            layers.every(
              (l) =>
                l.hasAttribute("data-renderlattice-ready") ||
                l.hasAttribute("data-renderlattice-error"),
            ));
        if (!ready) proof.blank++;
      }
      proof.frame = requestAnimationFrame(tick);
    };
    proof.frame = requestAnimationFrame(tick);
    Reflect.set(window, "switchFrameProof", proof);
  });
  await page.getByText("Canvas", { exact: true }).click();
  await page.locator("canvas[data-artwork-canvas][data-ready]").waitFor();
  await page.locator("[data-renderlattice-transition]").waitFor({ state: "detached" });
  await page.getByText("SVG", { exact: true }).click();
  await page.locator("[data-renderlattice-layer][data-renderlattice-ready]").first().waitFor();
  await page.locator("[data-renderlattice-transition]").waitFor({ state: "detached" });
  const switching = await page.evaluate(() => {
    const proof = Reflect.get(window, "switchFrameProof");
    cancelAnimationFrame(proof.frame);
    return { sampled: proof.sampled, blank: proof.blank, snapshots: proof.snapshots };
  });
  console.log("ENGINE_SWITCH", JSON.stringify(switching));
  assert.equal(switching.blank, 0, "No empty presentation during either switch");
  assert.deepEqual(errors, []);
  console.log("Drag performance cases", reports.length);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
