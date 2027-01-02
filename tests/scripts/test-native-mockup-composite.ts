import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import { mockupHomography, projectMockupPoint } from "render-lattice/core";
const work = mkdtempSync(join(tmpdir(), "mishop-native-composite-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/native-mockup-composite.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const base = await sharp({
    create: { width: 240, height: 180, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  const overlay = await sharp({
    create: { width: 80, height: 40, channels: 3, background: "#00ff00" },
  })
    .png()
    .toBuffer();
  const page = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 640, height: 480 },
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://localhost/", (route) =>
    route.fulfill({ contentType: "text/html", body: "<!doctype html><div id='app'></div>" }),
  );
  await page.route("http://localhost/base.png", (route) =>
    route.fulfill({ contentType: "image/png", body: base }),
  );
  await page.route("http://localhost/overlay.png", (route) =>
    route.fulfill({ contentType: "image/png", body: overlay }),
  );
  await page.goto("http://localhost/");
  await page.addStyleTag({
    content:
      (() => {
        try {
          return readFileSync(join(work, "app.css"), "utf8");
        } catch {
          return "";
        }
      })() +
      `
 .relative{position:relative}.isolate{isolation:isolate}.w-full{width:100%}.h-full{height:100%}.overflow-hidden{overflow:hidden}
 .absolute\\!{position:absolute!important}.inset-0{inset:0}.top-0{top:0}.left-0{left:0}
 .pointer-events-none{pointer-events:none}.origin-top-left{transform-origin:left top}.origin-center{transform-origin:center}
 .object-contain{object-fit:contain}.bg-white{background:white}
 `,
  });
  await page.addScriptTag({ path: js });
  const figure = page.locator("#model-preview figure"),
    content = figure.locator("div").first();
  const ready = () =>
    page.waitForFunction(
      () =>
        document.querySelector("#model-preview figure")?.getAttribute("data-mockup-readiness") ===
        "ready",
    );
  await ready();
  await figure.locator("canvas").waitFor();
  assert.equal(await figure.locator("[data-mockup-warp],svg").count(), 0);
  console.log("Default actual storefront model preview: Canvas");
  await page.getByText("SVG preview").click();
  await figure.locator('use[href="#artwork_7"]').waitFor();
  await ready();
  const samples = (raw: Buffer) => {
    const projection = mockupHomography(100, 100, {
      tl: { x: 0, y: 0 },
      tr: { x: 100, y: 4 },
      br: { x: 90, y: 98 },
      bl: { x: 4, y: 100 },
    });
    const pixel = (x: number, y: number) =>
      Array.from(
        raw.subarray(
          (Math.round(y) * 240 + Math.round(x)) * 3,
          (Math.round(y) * 240 + Math.round(x)) * 3 + 3,
        ),
      );
    const projected = (x: number, y: number) => {
      const p = projectMockupPoint(projection, { x, y });
      return pixel(20 + p.x, 15 + p.y);
    };
    return {
      left: projected(30, 50),
      right: projected(70, 50),
      mask: projected(10, 50),
      overlay: pixel(165, 40),
    };
  };
  const imageSamples = async (buffer: Buffer) =>
    samples(await sharp(buffer).resize(240, 180, { fit: "fill" }).removeAlpha().raw().toBuffer());
  const screen = async () => imageSamples(await content.screenshot());
  const near = (p: number[], expected: number[]) =>
    assert.ok(
      p.every((v, i) => Math.abs(v - expected[i]) <= 12),
      JSON.stringify({ p, expected }),
    );
  const check = (p: ReturnType<typeof samples>, changed = false) => {
    near(p.left, changed ? [0, 255, 255] : [255, 0, 0]);
    near(p.right, [0, 0, 255]);
    near(p.mask, [255, 255, 255]);
    near(p.overlay, [128, 255, 128]);
  };
  const svg = await screen();
  check(svg);
  const draft = page.locator("#draft-model-preview figure");
  await draft.locator('use[href="#artwork_7_live"]').waitFor();
  const draftScreen = async () => imageSamples(await draft.locator("div").first().screenshot());
  check(await draftScreen());
  await page.getByText("Change draft live").click();
  check(await draftScreen(), true);
  check(await screen());
  assert.equal(await figure.locator('use[href="#artwork_7"]').count(), 1);
  const cssCorners = await figure
    .locator("[data-mockup-layer='1'] [data-mockup-warp]")
    .evaluate((el) => {
      const m = new DOMMatrix(getComputedStyle(el).transform);
      return [
        [0, 0],
        [100, 0],
        [100, 100],
        [0, 100],
      ].map(([x, y]) => {
        const p = new DOMPoint(x, y, 0, 1).matrixTransform(m);
        return [p.x / p.w, p.y / p.w];
      });
    });
  for (const [i, [x, y]] of [
    [0, 0],
    [100, 4],
    [90, 98],
    [4, 100],
  ].entries()) {
    assert.ok(Math.abs(cssCorners[i][0] - x) < 0.05 && Math.abs(cssCorners[i][1] - y) < 0.05);
  }
  await page.getByText("Change artwork live").click();
  check(await screen(), true);
  await page.getByText("Canvas preview").click();
  await ready();
  await page.waitForFunction(() => {
    const canvas = document.querySelector<HTMLCanvasElement>("#model-preview figure canvas");
    return canvas?.width === 480;
  });
  await page.waitForTimeout(100);
  assert.equal(await figure.locator("canvas").count(), 1);
  assert.equal(await figure.locator("[data-mockup-warp],svg").count(), 0);
  const native = await screen();
  check(native, true);
  await draft.locator("canvas").waitFor();
  check(await draftScreen(), true);
  await page.getByText("Change draft live").click();
  check(await draftScreen());
  check(await screen(), true);
  const calls = await page.evaluateHandle(() => {
    const counts = { gpu: 0, mesh: 0 };
    const draw = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (...args) {
      counts.gpu++;
      return Reflect.apply(draw, this, args);
    };
    const image = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (...args: unknown[]) {
      if (this.globalCompositeOperation === "copy") counts.mesh++;
      return Reflect.apply(image, this, args);
    };
    return counts;
  });
  await page.getByText("GPU toggle").click();
  await page.waitForFunction((c) => c.mesh > 0, calls);
  assert.equal((await calls.jsonValue()).gpu, 0);
  check(await screen(), true);
  await page.getByText("Change artwork live").click();
  await page.waitForTimeout(100);
  check(await screen());
  await page.getByText("GPU toggle").click();
  await page.waitForFunction((c) => c.gpu > 0, calls);
  check(await screen());
  const bytes = await page.evaluate(() => Reflect.get(window, "__captureModel")());
  const exported = await imageSamples(Buffer.from(bytes));
  check(exported);
  assert.deepEqual(errors, []);
  console.log("Actual product preview SVG/Canvas/live frame/CPU/GPU & WebP export parity", {
    svg,
    native,
    exported,
    calls: await calls.jsonValue(),
  });
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
