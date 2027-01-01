/** Rebuild from editable authored layers: vpx scripts/pod-templates/generate-type-calendar.ts.
 * No database, account, external asset or network access is used. */
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { zipSync } from "fflate";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { typeCalendarDesign, previewRef } from "./type-calendar-design";
import type {} from "./type-calendar-browser";
const dir = mkdtempSync(join(tmpdir(), "mishop-template-calendar-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const bundle = join(dir, "preview.js");
  execFileSync("node_modules/.bin/esbuild", [
    "scripts/pod-templates/type-calendar-browser.ts",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + bundle,
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  await page.setContent("<!doctype html><html><body></body></html>");
  await page.addScriptTag({ path: bundle });
  const data = await page.evaluate(() => window.renderTypeCalendar());
  const bytes = await sharp(Buffer.from(data.split(",")[1], "base64"))
    .resize({ width: 840 })
    .webp({ quality: 92 })
    .toBuffer();
  const digest = (value: Buffer | string) => createHash("sha256").update(value).digest("hex");
  const hash = digest(bytes);
  const manifest = JSON.stringify({
    version: 1,
    kind: "mishop.design-archive",
    design: typeCalendarDesign,
    categories: [],
    options: [],
    fonts: [],
    assets: [{ ref: previewRef, sha256: hash, mime: "image/webp", bytes: bytes.length }],
  });
  const zip = zipSync(
    {
      "manifest.json": Buffer.from(manifest),
      "manifest.sha256": Buffer.from(digest(manifest)),
      [`assets/${hash}`]: bytes,
    },
    { level: 0 },
  );
  mkdirSync("public/pod-templates", { recursive: true });
  mkdirSync("src/customization/builtin-templates", { recursive: true });
  writeFileSync("public/pod-templates/type-calendar.webp", bytes);
  writeFileSync("src/customization/builtin-templates/type-calendar.zip", zip);
  console.log(
    `Rendered ${typeCalendarDesign.templates[0].layers.length} editable layers; preview=${bytes.length}, archive=${zip.length}`,
  );
} finally {
  await browser.close();
  rmSync(dir, { recursive: true, force: true });
}
