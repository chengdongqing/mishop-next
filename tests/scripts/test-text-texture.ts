import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type {} from "./fixtures/text-texture";
const work = mkdtempSync(join(tmpdir(), "mishop-text-texture-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/text-texture.tsx",
    "--bundle",
    "--external:@pod/features/(admin)/artwork-editor/artwork-canvas/controls/layer-control",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage();
  await page.addScriptTag({
    content: `window.require = (name) => { if (name === "@pod/features/(admin)/artwork-editor/artwork-canvas/controls/layer-control") return { LayerPlaceholder: () => null }; throw Error(name); };`,
  });
  await page.addScriptTag({ path: js });
  const results = await page.evaluate(() => window.runTextTexture());
  console.log(results);
  for (const { options, result } of results) {
    const label = JSON.stringify(options);
    assert.ok(result.expected > 100 && result.actual > 100, `Texture not visible ${label}`);
    assert.ok(result.overlap > 0.75, `Texture glyph shape mismatch ${label}: ${result.overlap}`);
    assert.ok(result.channelError < 15, `Texture color mismatch ${label}: ${result.channelError}`);
    assert.ok(result.red + result.blue > 100, `Texture color pixels missing ${label}`);
    if (!options.rtl && options.align !== "right")
      assert.ok(
        result.red > 80 && result.blue > 80,
        `Texture cover did not include both colors ${label}`,
      );
    assert.equal(result.svgBlobs, 0, `Native texture serialized SVG ${label}`);
    assert.ok(result.firstGlyphs > 0, `Texture did not render Canvas glyphs ${label}`);
    assert.equal(result.glyphs, result.firstGlyphs, `Glyph cache not reused ${label}`);
    assert.ok(result.cacheIdentical, `Cached texture changed on repeated draw ${label}`);
  }
  console.log("Real editor/preview native image-texture glyph and paragraph clipping passed");
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
