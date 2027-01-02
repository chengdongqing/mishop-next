import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const temp = mkdtempSync(join(tmpdir(), "material-lattice-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--enable-unsafe-webgpu", "--enable-unsafe-swiftshader"],
});
try {
  const js = join(temp, "fixture.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/material-lattice-browser.ts",
    "--bundle",
    "--platform=browser",
    "--outfile=" + js,
  ]);
  const page = await browser.newPage({ viewport: { width: 720, height: 400 } });
  const failures: string[] = [];
  page.on("pageerror", (e) => failures.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error" || m.type() === "warning") failures.push(m.text().slice(0, 500));
  });
  await page.route("http://localhost/material-lattice", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><style>body{background:#bbb;display:grid;grid-template-columns:repeat(6,112px);gap:5px}</style>",
    }),
  );
  await page.goto("http://localhost/material-lattice");
  await page.addScriptTag({ path: js });
  const { summaries, presets, mapResults } = await page.evaluate(() =>
    Reflect.get(window, "verifyMaterialLattice")(),
  );
  console.log(JSON.stringify(summaries));
  console.log("Browser diagnostics:", failures);
  assert.equal(presets, 9);
  for (const backend of ["webgpu", "canvas2d"]) {
    const values = mapResults.filter((x: { backend: string }) => x.backend === backend);
    assert.equal(values.length, 9);
    assert(
      values.slice(1).every((x: { signature: number }) => x.signature !== values[0].signature),
      backend + " every uploaded map must affect rendered pixels",
    );
  }
  assert(
    summaries
      .slice(0, 6)
      .every(
        (x: { backend: string[]; coverage: number }) =>
          x.backend.includes("webgpu") && x.coverage > 100,
      ),
  );
  assert(
    summaries
      .slice(6)
      .every(
        (x: { backend: string[]; coverage: number }) =>
          x.backend.includes("canvas2d") && x.coverage > 100,
      ),
  );
  assert(summaries.every((x: { corner: number; sum: number }) => x.corner === 0 && x.sum > 0));
  assert(summaries[3].alpha < summaries[2].alpha);
  if (process.env.MATERIAL_SCREENSHOT)
    await page.screenshot({ path: process.env.MATERIAL_SCREENSHOT });
} finally {
  await browser.close();
  rmSync(temp, { recursive: true, force: true });
}
