/** Real ImportModal and archive upload. The intercept returns exact bundled ZIP
 * bytes but never calls a live store mutation or logged-in account. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { existsSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { designTemplates } from "../../src/customization/contracts/api/design-archive";
const require = createRequire(import.meta.url),
  { build } = createRequire(require.resolve("vite-plus"))("esbuild");
const tailwind = require("@tailwindcss/postcss"),
  postcss = createRequire(require.resolve("@tailwindcss/postcss"))("postcss");
const work = mkdtempSync(join(tmpdir(), "mishop-template-import-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
type Plugin = {
  onResolve(
    options: { filter: RegExp },
    resolve: (args: { path: string }) => { path: string; namespace: string },
  ): void;
  onLoad(
    options: { filter: RegExp; namespace: string },
    load: (args: { path: string }) => { contents: string; loader: string; resolveDir: string },
  ): void;
};
try {
  const js = join(work, "demo.js");
  await build({
    entryPoints: ["tests/scripts/fixtures/builtin-template-import.tsx"],
    bundle: true,
    logOverride: { "import-is-undefined": "silent" },
    platform: "browser",
    loader: { ".svg": "dataurl" },
    outfile: js,
    define: { "process.env.NODE_ENV": JSON.stringify("production"), "process.env": "{}" },
    plugins: [
      {
        name: "isolated-template",
        setup(build: Plugin) {
          build.onResolve(
            { filter: /^(\.\/rpc-actions|@pod\/features\/standalone\/imports\/teeinblue-jobs)$/ },
            (args) => ({ path: args.path, namespace: "isolated-template" }),
          );
          build.onLoad({ filter: /.*/, namespace: "isolated-template" }, (args) => ({
            loader: "js",
            resolveDir: process.cwd(),
            contents: args.path.endsWith("teeinblue-jobs")
              ? 'export function useTeeinblueJobs(selector){return selector({enqueue:async(input)=>{window.__enqueued=input; return {status:"queued"}}})}'
              : "export {}",
          }));
        },
      },
    ],
  });
  const globalPath = "src/app/globals.css";
  const globalCss = await postcss([tailwind({ base: process.cwd(), optimize: false })]).process(
    readFileSync(globalPath, "utf8"),
    { from: globalPath },
  );
  for (const { slug } of designTemplates) {
    const preview = "public/pod-templates/" + slug + ".webp";
    const zip = "src/customization/builtin-templates/" + slug + ".zip";
    for (const path of [preview, zip]) {
      if (!existsSync(path)) throw new Error("Awaiting generated asset " + path);
    }
  }
  const page = await browser.newPage({ viewport: { width: 1200, height: 860 } });
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  let fetched = "",
    uploaded = Buffer.alloc(0);
  let release!: () => void;
  let pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("http://localhost/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html data-mishop-admin-theme="light" data-mishop-admin-scope="admin"><div id="app"></div></html>',
    }),
  );
  await page.route("http://localhost/pod-templates/*", (route) => {
    const path = new URL(route.request().url()).pathname;
    assert.ok(designTemplates.some(({ slug }) => path === "/pod-templates/" + slug + ".webp"));
    return route.fulfill({ contentType: "image/webp", body: readFileSync("public" + path) });
  });
  await page.route(
    "http://localhost/api/admin/customization/design-archive?template=*",
    async (route) => {
      fetched = new URL(route.request().url()).searchParams.get("template")!;
      assert.ok(designTemplates.some(({ slug }) => slug === fetched));
      await pending;
      return route.fulfill({
        contentType: "application/zip",
        body: readFileSync("src/customization/builtin-templates/" + fetched + ".zip"),
      });
    },
  );
  await page.route("http://localhost/api/admin/customization/design-archive", (route) => {
    assert.equal(route.request().method(), "POST");
    assert.equal(route.request().headers()["content-type"], "application/zip");
    uploaded = Buffer.from(route.request().postDataBuffer()!);
    return route.fulfill({ json: { ok: true, data: { status: "imported" } } });
  });
  await page.goto("http://localhost/");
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
  const modal = page.getByRole("dialog");
  const ok = page.getByRole("button", { name: "确定", exact: true });
  const templateTab = modal.locator("label").filter({ hasText: "设计模板" });
  const cards = modal.locator("button[aria-pressed]");
  const tab = (name: string) => page.getByRole("radio", { name, exact: true });
  async function gallery(theme: string, width: number, height: number) {
    await page.setViewportSize({ width, height });
    await templateTab.click();
    await page.waitForFunction(
      () =>
        [...document.querySelectorAll<HTMLImageElement>('img[src^="/pod-templates/"]')].length ===
          4 &&
        [...document.querySelectorAll<HTMLImageElement>('img[src^="/pod-templates/"]')].every(
          (img) => img.complete && img.naturalWidth > 0,
        ),
    );
    assert.equal(await cards.count(), 4);
    const geometry = await cards.evaluateAll((nodes) =>
      nodes.map((el) => {
        const image = el.querySelector("img")!;
        const label = el.lastElementChild!;
        const rect = el.getBoundingClientRect();
        const img = image.getBoundingClientRect();
        return {
          x: rect.x,
          y: rect.y,
          w: rect.width,
          h: rect.height,
          imgWidth: img.width,
          imgHeight: img.height,
          ratio: image.naturalWidth / image.naturalHeight,
          fit: getComputedStyle(image).objectFit,
          text: getComputedStyle(label).color,
          bg: getComputedStyle(el).backgroundColor,
          textOverflow: label.scrollWidth > label.clientWidth + 1,
        };
      }),
    );
    for (const g of geometry) {
      assert.ok(g.w > 100 && g.imgWidth > 100 && g.imgHeight > 60, JSON.stringify(g));
      assert.equal(g.fit, "contain");
      assert.ok(!g.textOverflow);
      assert.ok(g.x >= 0 && g.x + g.w <= width + 1, JSON.stringify(g));
    }
    if (width > 420) assert.ok(Math.abs(geometry[0].y - geometry[1].y) < 1);
    else assert.ok(geometry[1].y > geometry[0].y + geometry[0].h - 1);
    await cards.last().scrollIntoViewIfNeeded();
    await cards.last().click();
    assert.equal(await cards.last().getAttribute("aria-pressed"), "true");
    const selected = await cards.last().evaluate((el) => ({
      border: getComputedStyle(el).borderColor,
      outline: getComputedStyle(el).outlineWidth,
    }));
    assert.equal(selected.outline, "1px");
    assert.ok(await ok.isEnabled());
    const footer = await ok.boundingBox();
    assert.ok(
      footer && footer.y >= 0 && footer.y + footer.height <= height + 1,
      "Confirm button stays visible on the viewport: " + JSON.stringify(footer),
    );
    await page.screenshot({ path: join(work, `gallery-${theme}-${width}.png`) });
    console.log(theme, width, JSON.stringify({ geometry, selected }));
  }
  await modal.waitFor();
  assert.ok(await tab("商品链接").isChecked());
  await gallery("light", 1200, 860);
  assert.equal(fetched, "");
  await gallery("light", 390, 720);
  await page.setViewportSize({ width: 1200, height: 860 });
  await page.keyboard.press("Escape");
  await modal.waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Change theme" }).click();
  await page.getByRole("button", { name: "Open import" }).click();
  await gallery("dark", 1200, 860);
  await gallery("dark", 390, 720);
  // Directly check each preview's actual original ZIP byte-for-byte after GET→POST.
  for (const [index, { slug }] of designTemplates.entries()) {
    if (index > 0) {
      await page.getByRole("button", { name: "Open import" }).click();
      await templateTab.click();
    }
    pending = new Promise<void>((resolve) => {
      release = resolve;
    });
    fetched = "";
    const card = cards.nth(index);
    await card.click();
    await ok.click();
    await page.waitForFunction(() =>
      document.querySelector('button[aria-label="确定"]')?.classList.contains("ant-btn-loading"),
    );
    assert.ok(await ok.isDisabled());
    release();
    await modal.waitFor({ state: "hidden" });
    assert.equal(fetched, slug);
    assert.deepEqual(
      uploaded,
      readFileSync("src/customization/builtin-templates/" + slug + ".zip"),
    );
  }
  await page.getByRole("button", { name: "Open import" }).click();
  await modal.locator("label").filter({ hasText: "ZIP 文件" }).click();
  await modal.locator('input[type="file"]').setInputFiles({
    name: "existing.zip",
    mimeType: "application/zip",
    buffer: Buffer.from("existing"),
  });
  await ok.click();
  await modal.waitFor({ state: "hidden" });
  assert.deepEqual(uploaded, Buffer.from("existing"));
  await page.getByRole("button", { name: "Open import" }).click();
  await modal.getByRole("radiogroup").locator("label").filter({ hasText: "商品链接" }).click();
  await modal.getByRole("textbox", { name: "商品链接" }).fill("https://example.invalid/product");
  await ok.click();
  await modal.waitFor({ state: "hidden" });
  assert.deepEqual(await page.evaluate(() => Reflect.get(window, "__enqueued")), {
    sourceUrl: "https://example.invalid/product",
  });
  assert.deepEqual(errors, []);
  console.log("PASS", work);
} finally {
  await browser.close();
  if (!process.env.MISHOP_KEEP_SCREENSHOTS) rmSync(work, { recursive: true, force: true });
}
