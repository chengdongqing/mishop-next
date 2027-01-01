/** Hidden artwork must never enlarge the admin document past its footer, while
 * both SVG <use> and native Canvas subscribers keep receiving live source updates. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
const work = mkdtempSync(join(tmpdir(), "mishop-artwork-source-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/hidden-artwork-source.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
  await page.setContent('<style>body{margin:0}header{height:64px}</style><div id="root"></div>');
  await page.addStyleTag({ content: readFileSync(join(work, "demo.css"), "utf8") });
  await page.addScriptTag({ path: js });
  const host = page.locator("[data-hidden-source]"),
    source = page.locator("#artwork_42"),
    last = page.locator("[data-last-content]");
  await source.waitFor({ state: "attached" });
  const measure = () =>
    page.evaluate(() => {
      const f = document.querySelector("footer")!.getBoundingClientRect(),
        l = document.querySelector("[data-last-content]")!.getBoundingClientRect(),
        s = document.querySelector("#artwork_42")!.getBoundingClientRect();
      return {
        footerHeight: f.height,
        contentGap: f.top - l.bottom,
        extra: document.documentElement.scrollHeight - (f.bottom + scrollY),
        sourceWidth: s.width,
        sourceHeight: s.height,
      };
    });
  const pixel = async () =>
    Array.from(
      await sharp(await last.screenshot())
        .extract({ left: 15, top: 48, width: 1, height: 1 })
        .removeAlpha()
        .raw()
        .toBuffer(),
    );
  const fixed = await measure();
  assert.deepEqual(fixed, {
    footerHeight: 65,
    contentGap: 32,
    extra: 0,
    sourceWidth: 300,
    sourceHeight: 960,
  });
  assert.deepEqual(await pixel(), [0, 170, 51]);
  // Recreate old source positioning within the actual relative AntD-like ancestor.
  await host.evaluate((e) => {
    e.style.cssText =
      "position:absolute!important;top:auto;left:-9999px;width:auto;height:auto;overflow:visible;";
  });
  const before = await measure();
  assert.ok(before.extra > 500, JSON.stringify(before));
  assert.equal(before.footerHeight, fixed.footerHeight);
  assert.equal(before.contentGap, fixed.contentGap);
  await host.evaluate((e) => e.removeAttribute("style"));
  assert.equal((await measure()).extra, 0);
  await page.getByText("Change color").click();
  assert.deepEqual(await pixel(), [34, 102, 221]);
  await page.getByText("Switch engine").click();
  await page.waitForFunction(
    () => document.querySelector<HTMLCanvasElement>("#artwork_42")?.dataset.ready,
  );
  assert.equal((await measure()).extra, 0);
  assert.ok((await measure()).sourceWidth > 0 && (await measure()).sourceHeight > 0);
  // Visible preview consumers only subscribe while intersecting the viewport.
  await last.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>("[data-last-content] canvas");
    return (
      c?.getContext("2d")?.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1)
        .data[2] === 221
    );
  });
  assert.deepEqual(await pixel(), [34, 102, 221]);
  await page.getByText("Change color").click();
  await last.scrollIntoViewIfNeeded();
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>("[data-last-content] canvas");
    return (
      c?.getContext("2d")?.getImageData(Math.floor(c.width / 2), Math.floor(c.height / 2), 1, 1)
        .data[1] === 170
    );
  });
  assert.deepEqual(await pixel(), [0, 170, 51]);
  console.log(
    "Hidden source layout: old footer overflow",
    before.extra,
    "px, new",
    fixed.extra,
    "px; footer height",
    fixed.footerHeight,
    "px; live SVG and Canvas source verified.",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
