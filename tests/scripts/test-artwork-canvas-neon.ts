/** Tests actual editor and product mockup NeonLayer components in a real browser. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const work = mkdtempSync(join(tmpdir(), "mishop-canvas-neon-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/artwork-canvas-neon.tsx",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://localhost/", (route) =>
    route.fulfill({
      contentType: "text/html",
      body: '<!doctype html><style>body{background:#181818;color:white}</style><div id="app"></div>',
    }),
  );
  await page.goto("http://localhost/");
  await page.addStyleTag({ content: readFileSync(join(work, "demo.css"), "utf8") });
  await page.addScriptTag({ path: js });
  const fixed = async (id: string) =>
    sharp(await page.locator("#" + id).screenshot())
      .extract({ left: 0, top: 0, width: 720, height: 250 })
      .removeAlpha()
      .raw()
      .toBuffer();
  const svg = await fixed("preview");
  const phases: Buffer[] = [];
  for (const seconds of [0, 1, 2]) {
    await page.locator("#preview svg").evaluate((el, t) => {
      const svg = el as SVGSVGElement;
      svg.pauseAnimations();
      svg.setCurrentTime(t);
    }, seconds);
    phases.push(
      await sharp(await page.locator("#preview").screenshot())
        .extract({ left: 0, top: 252, width: 720, height: 252 })
        .removeAlpha()
        .raw()
        .toBuffer(),
    );
  }
  let svgOn = 0,
    svgOff = 0,
    svgReturn = 0;
  for (let i = 0; i < phases[0].length; i += 3) {
    const delta = (f: Buffer) =>
      Math.abs(f[i] - 24) + Math.abs(f[i + 1] - 24) + Math.abs(f[i + 2] - 24);
    // Ignore opaque letter/outline pixels visible in the faded frame.
    if (delta(phases[1]) <= 4) {
      svgOn += delta(phases[0]);
      svgOff += delta(phases[1]);
      svgReturn += delta(phases[2]);
    }
  }
  const phase = await page.evaluate(() =>
    (
      window as unknown as {
        sampleNeonPhase(): Promise<{
          on: number;
          off: number;
          returning: number;
          glowOnly: number;
        }>;
      }
    ).sampleNeonPhase(),
  );
  console.log("Last RGB swatch real SVG and Canvas glow phase", {
    svgOn,
    svgOff,
    svgReturn,
    phase,
  });
  assert.ok(
    svgOn > svgOff + 10000 && svgReturn > svgOff + 10000,
    "SVG reference has no measurable glow pulse",
  );
  assert.ok(
    phase.on > phase.off * 1.2 && phase.returning > phase.off * 1.2 && phase.glowOnly > 10000,
    "Canvas last RGB swatch lost its breathing halo",
  );
  const calls = await page.evaluateHandle(() => {
    const stats = { blob: 0, fill: 0, stroke: 0, gradients: 0, blur: 0 };
    const create = URL.createObjectURL;
    URL.createObjectURL = (object) => {
      if (object instanceof Blob && object.type.includes("svg")) stats.blob++;
      return create.call(URL, object);
    };
    const fill = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args: Parameters<typeof fill>) {
      stats.fill++;
      Reflect.apply(fill, this, args);
    };
    const stroke = CanvasRenderingContext2D.prototype.strokeText;
    CanvasRenderingContext2D.prototype.strokeText = function (...args: Parameters<typeof stroke>) {
      stats.stroke++;
      Reflect.apply(stroke, this, args);
    };
    const gradient = CanvasRenderingContext2D.prototype.createLinearGradient;
    CanvasRenderingContext2D.prototype.createLinearGradient = function (
      ...args: Parameters<typeof gradient>
    ) {
      stats.gradients++;
      return Reflect.apply(gradient, this, args);
    };
    const draw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      ...args: [CanvasImageSource, ...number[]]
    ) {
      if (this.filter?.startsWith("blur(")) stats.blur++;
      Reflect.apply(draw, this, args);
    };
    return stats;
  });
  await page.getByText("Canvas", { exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll("canvas[data-ready]").length === 2);
  assert.equal(await page.locator("#editor svg,#preview svg").count(), 0);
  const after = await fixed("preview");
  let diff = 0;
  for (let i = 0; i < svg.length; i++) diff += Math.abs(svg[i] - after[i]);
  console.log("Fixed neon SVG/Canvas mean channel difference", diff / svg.length);
  assert.ok(diff / svg.length < 7, "Fixed neon visual mismatch");
  const getFrame = (selector: string, y: number) =>
    page.locator(selector).evaluate((c, p) => {
      const canvas = c as HTMLCanvasElement;
      const pixels = canvas.getContext("2d")!.getImageData(0, p, canvas.width, 100).data;
      let color = 0,
        acc = 0;
      for (let i = 0; i < pixels.length; i += 4) {
        if (pixels[i + 3]) color++;
        acc = (acc + pixels[i] * 13 + pixels[i + 1] * 7 + pixels[i + 2] * 3 + pixels[i + 3]) >>> 0;
      }
      return { color, acc };
    }, y);
  await page.waitForTimeout(240);
  const first = await calls.jsonValue();
  assert.equal(first.blob, 0, "Actual neon used SVG blob fallback");
  assert.ok(
    first.fill > 0 && first.stroke > 0 && first.gradients > 0 && first.blur > 0,
    JSON.stringify(first),
  );
  const pulse = await getFrame("#preview canvas", 330),
    flow = await getFrame("#preview canvas", 580);
  assert.ok(pulse.color > 0 && flow.color > 0, "Neon is blank");
  await page.waitForTimeout(300);
  const next = await calls.jsonValue();
  assert.equal(next.fill, first.fill, "Animation repeatedly reshaped glyph masks");
  assert.equal(next.stroke, first.stroke, "Animation repeatedly shaped outline");
  assert.equal(next.blur, first.blur, "Animation repeatedly blurred static masks");
  assert.equal(next.blob, 0);
  assert.ok(next.gradients > first.gradients, "Flow gradient stopped");
  assert.notEqual((await getFrame("#preview canvas", 330)).acc, pulse.acc);
  assert.notEqual((await getFrame("#preview canvas", 580)).acc, flow.acc);
  await page.getByText("Change fixed").click();
  await page.waitForTimeout(200);
  const edited = await fixed("preview");
  assert.notDeepEqual(edited, after, "Editing did not invalidate neon cache");
  const changed = await calls.jsonValue();
  assert.ok(
    changed.fill > next.fill && changed.fill - next.fill <= 2,
    "Unmodified neon layers lost their glyph cache",
  );
  assert.ok(changed.stroke > next.stroke && changed.stroke - next.stroke <= 2);
  assert.ok(changed.blur > next.blur && changed.blur - next.blur <= 6);
  await page.getByText("Resize").click();
  await page.waitForFunction(
    () => document.querySelector<HTMLCanvasElement>("#preview canvas")?.width === 900,
  );
  const final = await calls.jsonValue();
  assert.equal(final.blob, 0);
  assert.ok(
    final.fill > next.fill && final.blur > next.blur,
    "Resize/edits did not rebuild glyph and blur caches",
  );
  assert.deepEqual(errors, []);
  console.log("Actual fixed, pulse and flow neon native; glyph and blur masks reused", {
    first,
    next,
    final,
  });
  const fixedBeforeSwitch = await getFrame("#preview canvas", 65);
  await page.getByText("Select last RGB effect").click();
  await page.waitForFunction((old) => {
    const c = document.querySelector<HTMLCanvasElement>("#preview canvas")!;
    const pixels = c.getContext("2d")!.getImageData(0, 65, c.width, 100).data;
    let acc = 0;
    for (let i = 0; i < pixels.length; i += 4)
      acc = (acc + pixels[i] * 13 + pixels[i + 1] * 7 + pixels[i + 2] * 3 + pixels[i + 3]) >>> 0;
    return acc !== old;
  }, fixedBeforeSwitch.acc);
  const lastStart = await getFrame("#preview canvas", 65);
  await page.waitForTimeout(700);
  const lastFaded = await getFrame("#preview canvas", 65);
  assert.notEqual(lastStart.acc, lastFaded.acc, "Selecting last RGB swatch did not animate");
  const rgbCalls = await calls.jsonValue();
  assert.ok(lastStart.color > 0 && lastFaded.color > 0, "RGB outline pixels missing");
  assert.ok(
    rgbCalls.stroke > 0 && rgbCalls.gradients >= final.gradients && rgbCalls.blob === 0,
    "RGB option did not render using native masks",
  );
  await page.getByText("Select last RGB effect").click();
  await page.waitForTimeout(150);
  assert.equal((await calls.jsonValue()).blob, 0);
  await page.getByText("SVG", { exact: true }).click();
  assert.equal(await page.locator("#editor svg,#preview svg").count(), 2);
  await calls.dispose();
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
