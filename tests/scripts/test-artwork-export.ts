/** Actual artwork-card more action and real archive-fetch/download client.
 * Only the Next navigation and unrelated clone/delete server calls are stubbed. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import { strToU8, zipSync, unzipSync } from "fflate";
import { designArchiveDisposition } from "../../src/customization/utils/design-archive-filename";
const require = createRequire(import.meta.url),
  { build } = createRequire(require.resolve("vite-plus"))("esbuild");
const tailwind = require("@tailwindcss/postcss"),
  postcss = createRequire(require.resolve("@tailwindcss/postcss"))("postcss");
const work = mkdtempSync(join(tmpdir(), "mishop-artwork-export-"));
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
    entryPoints: ["tests/scripts/fixtures/artwork-export.tsx"],
    bundle: true,
    loader: { ".svg": "dataurl" },
    platform: "browser",
    outfile: js,
    define: { "process.env.NODE_ENV": JSON.stringify("production"), "process.env": "{}" },
    plugins: [
      {
        name: "isolated-export",
        setup(build: Plugin) {
          build.onResolve(
            { filter: /^@pod\/(services\/artwork|routing\/navigation)$/ },
            (args) => ({ path: args.path, namespace: "artwork-export" }),
          );
          build.onLoad({ filter: /.*/, namespace: "artwork-export" }, (args) => ({
            loader: "js",
            resolveDir: process.cwd(),
            contents: args.path.endsWith("artwork")
              ? `export {exportArtwork} from "@pod/services/design-archive-client";export const cloneArtwork=async()=>({data:{}});export const deleteArtwork=async()=>({data:true});`
              : `import React from "react";export function Link({to,children,...props}){return React.createElement("a",{href:to,...props},children)}export function useNavigate(){return ()=>{}}`,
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
    viewport: { width: 1024, height: 768 },
    acceptDownloads: true,
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const storedName = "服务器保存名称",
    bytes = zipSync(
      { "manifest.json": strToU8(JSON.stringify({ design: { name: storedName, id: 42 } })) },
      { level: 0 },
    );
  let release!: () => void;
  const pending = new Promise<void>((resolve) => {
    release = resolve;
  });
  let requests = 0;
  await page.route("http://localhost/", (r) =>
    r.fulfill({
      contentType: "text/html",
      body: '<!doctype html><html data-mishop-admin-theme="light" data-mishop-admin-scope="admin"><div id="app"></div></html>',
    }),
  );
  await page.route("http://localhost/api/admin/customization/design-archive?*", async (r) => {
    requests++;
    assert.equal(new URL(r.request().url()).search, "?artworkId=42");
    if (requests <= 2) {
      if (requests === 1) await pending;
      await r.fulfill({
        status: 200,
        headers: {
          "Content-Type": "application/zip",
          "Content-Disposition": designArchiveDisposition(storedName, 42),
        },
        body: Buffer.from(bytes),
      });
    } else
      await r.fulfill({
        status: 400,
        json: { error: { message: "Synthetic archive unavailable" } },
      });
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
  const more = page.getByRole("button", { name: /More design actions/i }),
    preview = page.getByRole("button", { name: /Preview.*临时设计/i }),
    edit = page.getByRole("button", { name: /Edit.*临时设计/i }),
    copy = page.getByRole("button", { name: /Duplicate.*临时设计/i });
  await more.waitFor();
  await preview.waitFor();
  const before = await preview.boundingBox();
  await more.click();
  await page.getByRole("menuitem", { name: "Export design", exact: true }).click();
  await page.waitForFunction(() =>
    document.querySelector('button[aria-busy="true"]')?.classList.contains("ant-btn-loading"),
  );
  assert.equal(await more.getAttribute("aria-busy"), "true");
  assert.ok(await more.isDisabled());
  assert.ok(await preview.isEnabled());
  assert.ok(await edit.isEnabled());
  assert.ok(await copy.isEnabled());
  const during = await preview.boundingBox();
  assert.ok(
    before && during && Math.abs(before.x - during.x) < 1 && Math.abs(before.y - during.y) < 1,
    JSON.stringify({ before, during }),
  );
  assert.equal(await page.locator("article .ant-spin").count(), 0);
  await preview.click();
  assert.equal(await page.locator("#previews").textContent(), "1");
  const download = page.waitForEvent("download");
  release();
  const file = await download;
  assert.equal(file.suggestedFilename(), "临时设计 _ 夏天_ 🎉.zip");
  const output = readFileSync((await file.path())!);
  assert.deepEqual(output, Buffer.from(bytes));
  assert.equal(
    JSON.parse(new TextDecoder().decode(unzipSync(output)["manifest.json"])).design.name,
    storedName,
  );
  await page.waitForFunction(() => !document.querySelector('button[aria-busy="true"]'));
  assert.ok(await more.isEnabled());
  await page.getByText("Rename locally").click();
  const renamed = page.waitForEvent("download");
  await more.click();
  await page.getByRole("menuitem", { name: "Export design", exact: true }).click();
  const second = await renamed;
  assert.equal(second.suggestedFilename(), "最新未保存 名称 🎉.zip");
  assert.deepEqual(readFileSync((await second.path())!), Buffer.from(bytes));
  await page.waitForFunction(() => !document.querySelector('button[aria-busy="true"]'));
  await more.click();
  await page.getByRole("menuitem", { name: "Export design", exact: true }).click();
  await page.getByText("Synthetic archive unavailable", { exact: true }).waitFor();
  assert.ok(await more.isEnabled());
  assert.equal(requests, 3);
  assert.deepEqual(errors, []);
  console.log(
    "Artwork ZIP real browser: current Unicode name, byte-preserving download, compact in-place loading, preview untouched, failure restored",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
