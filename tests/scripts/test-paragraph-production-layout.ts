import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type {} from "./fixtures/paragraph-production-layout";
const work = mkdtempSync(join(tmpdir(), "mishop-prod-paragraph-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/paragraph-production-layout.tsx",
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
  // Only pointer-event placeholder is replaced; production text JSX and painter are unchanged.
  await page.addScriptTag({
    content: `window.require = (name) => { if (name === "@pod/features/(admin)/artwork-editor/artwork-canvas/controls/layer-control") return { LayerPlaceholder: () => null }; throw Error(name); };`,
  });
  await page.addScriptTag({ path: js });
  const result = await page.evaluate(() => window.runProductionParagraph());
  for (const row of result) {
    assert.ok(
      row.fittedSize >= 45,
      `shared font fitter unexpectedly shrank 50px to ${row.fittedSize}`,
    );
    assert.equal(row.svgCalls, 0, "direct native text accessed SVG");
    assert.equal(row.lines.length, 3, "expected three wrapped lines");
    assert.ok(row.nativeCalls >= 3, "authored layer rendered as bitmap instead of Canvas glyphs");
    for (const [engine, bounds] of [
      ["SVG", row.svg],
      ["Canvas", row.native],
    ] as const) {
      assert.equal(bounds.outside, 0, `${row.kind} ${row.align} ${engine} overflow`);
      if (row.align === "top")
        assert.ok(bounds.topGap <= 4, `${row.kind} ${engine} top-aligned gap ${bounds.topGap}`);
      else
        assert.ok(
          Math.abs(bounds.topGap - bounds.bottomGap) <= 3,
          `${row.kind} ${engine} centered gaps unequal: ${bounds.topGap}/${bounds.bottomGap}`,
        );
    }
  }
  console.log("Actual editor and preview paragraph layout regression passed", result);
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
