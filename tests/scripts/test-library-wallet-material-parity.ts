import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const work = mkdtempSync(join(tmpdir(), "mishop-wallet-material-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args: ["--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/library-wallet-material-parity.tsx",
    "--bundle",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ viewport: { width: 1040, height: 900 } });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.setContent('<!doctype html><div id="fixture"></div>');
  const bg = process.env.WALLET_BACKGROUND;
  if (bg)
    await page.evaluate(
      (value) => Reflect.set(window, "walletBackground", value),
      "data:image/png;base64," + readFileSync(bg).toString("base64"),
    );
  await page.evaluate(
    (legacy) => Reflect.set(window, "renderLatticeMaterial", !legacy),
    process.env.WALLET_LEGACY === "1",
  );
  await page.addScriptTag({ path: js });
  await page.waitForFunction(() => Reflect.get(window, "walletReady"));
  const pairs = page.locator("[data-wallet-pair]");
  const names = await pairs.evaluateAll((nodes) =>
    nodes.map((n) => n.getAttribute("data-wallet-pair")),
  );
  assert.equal(
    await page
      .locator(
        "[data-svg-material] image,[data-svg-material] foreignObject,[data-svg-material] canvas",
      )
      .count(),
    0,
  );
  if (process.env.WALLET_SCREENSHOT) {
    const shots: Buffer[] = [];
    for (let i = 0; i < 5; i++) shots.push(await pairs.nth(i).screenshot());
    await sharp({ create: { width: 1000, height: 1600, channels: 4, background: "#ffffff" } })
      .composite(shots.map((input, i) => ({ input, left: 0, top: i * 320 })))
      .png()
      .toFile(process.env.WALLET_SCREENSHOT);
  }
  // Inspect the alpha, not only the rendered-on-background colors.
  await page.addStyleTag({ content: "[data-wallet-pair]{background:none!important}" });
  // The old production SVG implementation is the visual oracle, not just
  // a synthetic unit fixture. Compare the identical text surfaces directly.
  const oracle = await browser.newPage({ viewport: { width: 1040, height: 900 } });
  oracle.on("pageerror", (e) => errors.push(e.message));
  await oracle.setContent('<!doctype html><div id="fixture"></div>');
  await oracle.evaluate(() => Reflect.set(window, "renderLatticeMaterial", false));
  await oracle.addScriptTag({ path: js });
  await oracle.waitForFunction(() => Reflect.get(window, "walletReady"));
  await oracle.addStyleTag({ content: "[data-wallet-pair]{background:none!important}" });
  const stats = [];
  for (let i = 0; i < names.length; i++) {
    const screenshot = await pairs.nth(i).screenshot({ omitBackground: true });
    const oracleScreenshot = await oracle
      .locator("[data-wallet-pair]")
      .nth(i)
      .screenshot({ omitBackground: true });
    const legacyPixels = await sharp(oracleScreenshot)
      .extract({ left: 0, top: 0, width: 500, height: 320 })
      .ensureAlpha()
      .raw()
      .toBuffer();
    const currentPixels = await sharp(screenshot)
      .extract({ left: 0, top: 0, width: 500, height: 320 })
      .ensureAlpha()
      .raw()
      .toBuffer();
    assert.ok(
      currentPixels.equals(legacyPixels),
      names[i] + ": library SVG must match the original production SVG pixels",
    );
    const get = (left: number) =>
      sharp(screenshot)
        .extract({ left, top: 0, width: 500, height: 320 })
        .ensureAlpha()
        .raw()
        .toBuffer();
    const [a, b] = await Promise.all([get(0), get(500)]);
    let union = 0,
      overlap = 0,
      alphaDiff = 0,
      alphaTotal = 0,
      edgeDiff = 0,
      edgeCount = 0,
      coreDiff = 0,
      coreCount = 0,
      totalDiff = 0,
      active = 0;
    let maxAlpha = 0;
    for (let x = 3; x < b.length; x += 4) maxAlpha = Math.max(maxAlpha, b[x]);
    for (let y = 3; y < 317; y++)
      for (let x = 3; x < 497; x++) {
        const j = (y * 500 + x) * 4,
          aa = a[j + 3],
          ba = b[j + 3];
        if (Math.max(aa, ba) <= 8) continue;
        active++;
        union++;
        if (Math.min(aa, ba) > 8) overlap++;
        alphaDiff += Math.abs(aa - ba);
        alphaTotal += Math.max(aa, ba);
        // Evaluate color together with coverage on a transparent premultiplied surface.
        const delta =
          Math.abs((a[j] * aa) / 255 - (b[j] * ba) / 255) +
          Math.abs((a[j + 1] * aa) / 255 - (b[j + 1] * ba) / 255) +
          Math.abs((a[j + 2] * aa) / 255 - (b[j + 2] * ba) / 255);
        totalDiff += delta;
        const nearEdge = [0, -3 * 4, 3 * 4, -3 * 500 * 4, 3 * 500 * 4].some(
          (offset) => b[j + offset + 3] < maxAlpha * 0.9,
        );
        if (nearEdge) {
          edgeCount++;
          edgeDiff += delta;
        } else {
          coreCount++;
          coreDiff += delta;
        }
      }
    const row = {
      name: names[i],
      active,
      alphaIoU: overlap / union,
      alphaError: alphaDiff / alphaTotal,
      edgeMean: edgeDiff / Math.max(1, edgeCount * 3),
      coreMean: coreDiff / Math.max(1, coreCount * 3),
      activeMean: totalDiff / Math.max(1, active * 3),
    };
    stats.push(row);
  }
  console.table(stats);
  assert.deepEqual(errors, []);
  if (process.env.WALLET_METRICS)
    writeFileSync(process.env.WALLET_METRICS, JSON.stringify(stats, null, 2));
  for (const row of stats) {
    assert.ok(row.active > 100, "Every test layer must be visible");
    assert.ok(row.alphaIoU > 0.9, "Glyph silhouettes must sufficiently overlap");
    assert.ok(row.activeMean < 12, "Native material colors must remain comparable");
    assert.ok(row.alphaError < 0.12, "Native material coverage must remain comparable");
    assert.ok(row.edgeMean < 15, "The relief edge must match the independent Canvas engine");
    if (row.name === "wallet-deboss") {
      assert.ok(row.edgeMean < 4.8, "The real A. LIN serif grooves must retain precise shading");
      assert.ok(
        row.alphaError < 0.055,
        "The real wallet engraving must not grow a soft outer halo",
      );
    }
  }
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
