/** Regenerate the built-in neon template without accessing any application DB.
 * Run with: vpx scripts/pod-templates/generate-neon-sign.ts */
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { zipSync, strToU8 } from "fflate";
import { chromium } from "playwright-core";
import type {} from "./neon-sign-browser";
import { backdropRef, previewRef, rgbRef } from "./neon-sign-design";

const sha = (data: Buffer | string) => createHash("sha256").update(data).digest("hex");
const fromDataUrl = (data: string) => Buffer.from(data.split(",")[1], "base64");
const work = mkdtempSync(join(tmpdir(), "mishop-neon-sign-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "neon-sign.js");
  execFileSync("node_modules/.bin/esbuild", [
    "scripts/pod-templates/neon-sign-browser.ts",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  await page.addScriptTag({ path: js });
  const { artwork, background, preview, changed, animated, svgNodes, flowChanged, svgFlowChanged } =
    await page.evaluate(() => window.renderNeonSign());
  assert.equal(svgNodes, 0, "preview used an SVG node");
  assert.ok(changed && animated.length === 2, "RGB badge and Neon Flow title must animate");
  assert.ok(
    animated.some((title) => title.includes("HOURS")) &&
      animated.some((title) => title.includes("OPEN LATE")),
  );
  assert.ok(flowChanged && svgFlowChanged, "Neon Flow must visibly advance in Canvas and SVG");
  const sources = [
    { ref: backdropRef, mime: "image/webp", bytes: fromDataUrl(background) },
    { ref: previewRef, mime: "image/webp", bytes: fromDataUrl(preview) },
    { ref: rgbRef, mime: "image/png", bytes: readFileSync("public" + rgbRef) },
    {
      ref: "/pod-assets/neon/spectrum.svg",
      mime: "image/svg+xml",
      bytes: readFileSync("public/pod-assets/neon/spectrum.svg"),
    },
  ];
  // Manifest contains only the actual portable design fields. No DB IDs or
  // buyer data, private media paths or remote network assets.
  const {
    name,
    width,
    high,
    type,
    style,
    templates,
    plan_config,
    img_pool,
    preview_image,
    thumb_image,
  } = artwork;
  const manifest = JSON.stringify({
    kind: "mishop.design-archive",
    version: 1,
    design: {
      name,
      width,
      high,
      type,
      style,
      templates,
      plan_config,
      img_pool,
      preview_image,
      thumb_image,
    },
    categories: [],
    options: [],
    fonts: [],
    assets: sources.map(({ ref, mime, bytes }) => ({
      ref,
      mime,
      bytes: bytes.length,
      sha256: sha(bytes),
    })),
  });
  const entries: Record<string, Uint8Array> = {
    "manifest.json": strToU8(manifest),
    "manifest.sha256": strToU8(sha(manifest)),
  };
  for (const source of sources) entries["assets/" + sha(source.bytes)] = source.bytes;
  const zip = zipSync(entries, { level: 0, mtime: new Date("2020-01-01T00:00:00Z") });
  mkdirSync("src/customization/builtin-templates", { recursive: true });
  mkdirSync("public/pod-templates", { recursive: true });
  writeFileSync("src/customization/builtin-templates/neon-sign.zip", zip);
  writeFileSync("public/pod-templates/neon-sign.webp", fromDataUrl(preview));
  console.log("Generated editable neon template", {
    layers: templates[0].layers.length,
    archiveBytes: zip.byteLength,
    previewBytes: fromDataUrl(preview).length,
    animated,
    svgNodes,
    flowChanged,
    svgFlowChanged,
  });
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
