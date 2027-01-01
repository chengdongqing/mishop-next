/** Native calendar keeps the shared date/layout model but never creates SVG. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
const work = mkdtempSync(join(tmpdir(), "mishop-calendar-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/native-calendar.tsx",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://localhost/", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
  );
  await page.goto("http://localhost/");
  await page.addScriptTag({ path: js });
  await page.locator("#calendar svg").waitFor();
  const screenshot = async () =>
    sharp(await page.locator("#calendar").screenshot())
      .removeAlpha()
      .raw()
      .toBuffer();
  const before = await screenshot();
  const stats = await page.evaluateHandle(() => {
    const result = { svg: 0, blob: 0, text: [] as string[], path: 0, crop: 0, shadow: 0 };
    const create = document.createElementNS;
    document.createElementNS = function (
      this: Document,
      ns: string | null,
      name: string,
      ...args: unknown[]
    ) {
      if (ns === "http://www.w3.org/2000/svg") result.svg++;
      return Reflect.apply(create, this, [ns, name, ...args]);
    } as typeof document.createElementNS;
    const blob = URL.createObjectURL;
    URL.createObjectURL = (object) => {
      if (object instanceof Blob && object.type.includes("svg")) result.blob++;
      return blob.call(URL, object);
    };
    const text = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof text>) {
      result.text.push(args[0]);
      Reflect.apply(text, this, args);
    };
    const fill = CanvasRenderingContext2D.prototype.fill;
    CanvasRenderingContext2D.prototype.fill = function (...args: unknown[]) {
      if (args[0] instanceof Path2D) result.path++;
      Reflect.apply(fill, this, args);
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      ...args: [CanvasImageSource, ...number[]]
    ) {
      if (args[0] instanceof HTMLImageElement && args.length === 9) {
        result.crop++;
        assertCrop(args);
      }
      if (args[0] instanceof HTMLCanvasElement && this.shadowBlur > 0) result.shadow++;
      Reflect.apply(draw, this, args);
    };
    function assertCrop(args: [CanvasImageSource, ...number[]]) {
      if (args[1] !== 30 || args[2] !== 0 || args[3] !== 60 || args[4] !== 60)
        throw Error("custom image did not use centered cover");
    }
    return result;
  });
  await page.getByText("Canvas", { exact: true }).click();
  const canvas = page.locator("#calendar canvas[data-native-scene]");
  await canvas.waitFor();
  await page.waitForFunction(() => document.querySelector("canvas[data-ready]"));
  assert.equal(await page.locator("#calendar svg").count(), 0);
  const after = await screenshot();
  const counts = await stats.jsonValue();
  assert.equal(counts.svg, 0, "Native calendar created hidden SVG");
  assert.equal(counts.blob, 0, "Native calendar rasterized SVG");
  assert.ok(
    counts.path >= 1 && counts.crop >= 1 && counts.shadow >= 2,
    "Calendar path/image/group shadow missing",
  );
  assert.ok(
    counts.text.includes("JANUARY") &&
      counts.text.includes("MON") &&
      counts.text.includes("31") &&
      counts.text.includes("28"),
    JSON.stringify(counts.text),
  );
  let diff = 0;
  for (let i = 0; i < before.length; i++) diff += Math.abs(before[i] - after[i]);
  console.log("Calendar SVG/Canvas mean channel difference", diff / before.length, counts);
  assert.ok(diff / before.length < 7, "Calendar visual regression");
  await page.getByText("Date change").click();
  await page.waitForFunction(() => document.querySelector("canvas[data-ready]"));
  await page.waitForTimeout(160);
  const edited = await screenshot();
  assert.notDeepEqual(edited, after, "Selected day heart did not move");
  const changed = await stats.jsonValue();
  assert.equal(changed.svg, 0);
  assert.equal(changed.blob, 0);
  await page.getByText("SVG", { exact: true }).click();
  await page.locator("#calendar svg").waitFor();
  assert.equal(await canvas.count(), 0);
  assert.deepEqual(errors, []);
  await stats.dispose();
  console.log(
    "Calendar locale, heart Path2D, centered crop, group shadow, date edits, engine switching verified",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
