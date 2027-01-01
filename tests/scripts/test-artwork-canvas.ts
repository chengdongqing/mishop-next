/** Browser parity check using a synthetic editor, no accounts or remote resources. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";

const work = mkdtempSync(join(tmpdir(), "mishop-canvas-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  // Force the native Canvas 2D material path here. Pixel/lighting parity of the
  // advanced material backends has dedicated coverage in test-material-webgl.ts.
  args: ["--disable-webgl"],
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/artwork-canvas.tsx",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  page.setDefaultTimeout(15000);
  const errors: string[] = [];
  page.on("pageerror", (error) => {
    errors.push(error.message);
    console.error(error.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "warning") console.warn(msg.text());
  });
  await page.route("**/*", (route) =>
    route.request().url() === "http://localhost/"
      ? route.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' })
      : route.abort(),
  );
  await page.goto("http://localhost/");
  await page.addStyleTag({ content: readFileSync(join(work, "demo.css"), "utf8") });
  await page.addStyleTag({
    content: "#editor > svg,#preview > svg,#modal > svg { width:100%; height:100%; display:block }",
  });
  await page.addScriptTag({ path: js });
  await page.locator("#preview > svg").waitFor();
  const editor = page.locator("#editor");
  const still = async () =>
    sharp(await page.locator("#preview").screenshot())
      .extract({ left: 0, top: 0, width: 720, height: 220 })
      .removeAlpha()
      .raw()
      .toBuffer();
  const before = await still();
  // A circular text layer must actually call Canvas glyph drawing, not decode
  // an SVG image that happens to look the same.
  const glyphCalls = await page.evaluateHandle(() => {
    const calls: string[] = [];
    const shadows: string[] = [];
    const masks: string[] = [];
    const alphaMasks: string[] = [];
    const svgCreations: string[] = [];
    const svgBlobs: string[] = [];
    const createElementNS = document.createElementNS.bind(document);
    document.createElementNS = ((...args: Parameters<typeof document.createElementNS>) => {
      if (args[0] === "http://www.w3.org/2000/svg") svgCreations.push(args[1]);
      return createElementNS(...args);
    }) as typeof document.createElementNS;
    const createObjectURL = URL.createObjectURL;
    URL.createObjectURL = function (object) {
      if (object instanceof Blob && object.type.includes("svg")) svgBlobs.push(object.type);
      return createObjectURL.call(URL, object);
    };
    const originalDraw = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      ...args: [CanvasImageSource, ...number[]]
    ) {
      if (this.shadowBlur > 0 && args[0] instanceof HTMLCanvasElement)
        shadows.push(this.shadowColor);
      if (
        this.globalCompositeOperation === "destination-in" &&
        args[0] instanceof HTMLCanvasElement
      )
        masks.push("native-mask");
      if (
        args[0] instanceof HTMLImageElement &&
        args[0].src.startsWith("data:image/svg+xml,") &&
        decodeURIComponent(args[0].src).includes('r="19"')
      )
        alphaMasks.push("shape-image");
      Reflect.apply(originalDraw, this, args);
    };
    const original = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (text, x, y, maxWidth) {
      calls.push(text);
      if (maxWidth === undefined) original.call(this, text, x, y);
      else original.call(this, text, x, y, maxWidth);
    };
    return { calls, shadows, masks, alphaMasks, svgCreations, svgBlobs };
  });
  await page.getByText("Canvas", { exact: true }).click();
  await page.waitForFunction(() => document.querySelectorAll("canvas[data-ready]").length === 3);
  const after = await still();
  const { calls, shadows, masks, alphaMasks, svgCreations, svgBlobs } =
    await glyphCalls.jsonValue();
  assert.deepEqual(svgCreations, [], "Canvas created hidden SVG elements");
  assert.deepEqual(svgBlobs, [], "Canvas serialized SVG layers");
  assert.ok(alphaMasks.length > 0, "Custom alpha shape image was not drawn natively");
  assert.ok(masks.length >= 2, "Image masks were not natively composited");
  assert.ok(
    Array.from("Curve").every((glyph) => calls.includes(glyph)),
    "Circular text was not drawn natively",
  );
  assert.ok(
    shadows.some((color) => color.includes("81, 32, 0")),
    "Straight text shadow was not composed by Canvas",
  );
  assert.ok(
    shadows.some((color) => color.includes("17, 34, 51")),
    "Curved text shadow was not composed by Canvas",
  );
  assert.ok(
    shadows.some((color) => color === "#223344" || color.includes("34, 51, 68")),
    "Paragraph shadow was not composed by Canvas",
  );
  let diff = 0;
  for (let i = 0; i < after.length; i++) diff += Math.abs(after[i] - before[i]);
  console.log("Mean channel difference", diff / after.length);
  assert.ok(diff / after.length < 3);
  assert.equal(
    await page
      .locator("#editor > svg,#preview > svg,#modal svg,[data-editor-rect-control]")
      .count(),
    0,
  );
  const canvas = page.locator("#preview").locator("canvas");
  assert.equal(await canvas.evaluate((c) => (c as HTMLCanvasElement).width), 720);
  const neon = () =>
    canvas.evaluate((c) =>
      Array.from(
        (c as HTMLCanvasElement).getContext("2d")!.getImageData(20, 304, 250, 76).data,
      ).join(","),
    );
  const frame = await neon();
  await page.waitForFunction(
    (previous) =>
      Array.from(
        document
          .querySelector<HTMLCanvasElement>("#preview canvas")!
          .getContext("2d")!
          .getImageData(20, 304, 250, 76).data,
      ).join(",") !== previous,
    frame,
  );
  const rect = (await editor.boundingBox())!;
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    await page.mouse.move(rect.x + x, rect.y + y);
    await page.mouse.down();
    await page.mouse.move(rect.x + x + dx, rect.y + y + dy, { steps: 3 });
    await page.mouse.up();
  };
  await page.mouse.click(rect.x + 38, rect.y + 30);
  await page.waitForFunction(
    () => document.querySelector("#editor")?.getAttribute("data-selected") === "true",
  );
  await page.waitForFunction(
    () =>
      document
        .querySelector<HTMLCanvasElement>("#editor canvas")!
        .getContext("2d")!
        .getImageData(192, 68, 1, 1).data[3] > 0,
  );
  const maskedPixels = () =>
    canvas.evaluate((c) =>
      Array.from(
        (c as HTMLCanvasElement).getContext("2d")!.getImageData(500, 125, 100, 100).data,
      ).join(","),
    );
  const maskedBefore = await maskedPixels();
  await drag(38, 30, 40, 0);
  await page.waitForFunction(
    () => document.querySelector("#editor")?.getAttribute("data-x") === "58",
  );
  await page.waitForFunction(() =>
    Array.from(document.querySelectorAll<HTMLCanvasElement>("#preview canvas,#modal canvas")).every(
      (c) =>
        c
          .getContext("2d")!
          .getImageData(120, 40, 70, 60)
          .data.some((v, i) => i % 4 === 0 && v < 90),
    ),
  );
  const maskedAfter = await maskedPixels();
  assert.notEqual(maskedAfter, maskedBefore, "Repositioned mask content did not update");
  await drag(118, 60, 30, 25);
  await page.waitForFunction(
    () => Number(document.querySelector("#editor")?.getAttribute("data-width")) > 75,
  );
  await drag(103, -14, 60, 60);
  await page.waitForFunction(
    () => Math.abs(Number(document.querySelector("#editor")?.getAttribute("data-angle"))) > 45,
  );
  const photo = page.getByText("photo", { exact: true });
  await photo.click();
  await page.waitForFunction(() => document.querySelector("#editor canvas[data-failed-layers]"));
  assert.equal(await editor.locator("canvas").isVisible(), true);
  await photo.click();
  await page.waitForFunction(() => !document.querySelector("#editor canvas[data-failed-layers]"));
  for (const name of ["one", "six"]) {
    await page.getByText(name, { exact: true }).click();
    await page.waitForFunction(
      (n) => document.querySelectorAll("#copies canvas").length === n,
      name === "one" ? 1 : 6,
    );
    const stats = await page.evaluate(async () => {
      const targets = Array.from(document.querySelectorAll<HTMLCanvasElement>("#copies canvas"));
      const times: number[] = [];
      const counts = targets.map(() => 0);
      const original = CanvasRenderingContext2D.prototype.drawImage;
      const started = performance.now();
      let start = 0;
      CanvasRenderingContext2D.prototype.drawImage = function (
        ...args: [CanvasImageSource, ...number[]]
      ) {
        const index = targets.indexOf(this.canvas);
        if (index === 0) start = performance.now();
        Reflect.apply(original, this, args);
        if (index >= 0) counts[index]++;
        if (index === targets.length - 1) times.push(performance.now() - start);
      };
      await new Promise((resolve) => setTimeout(resolve, 2400));
      CanvasRenderingContext2D.prototype.drawImage = original;
      const elapsed = performance.now() - started;
      return {
        counts,
        fps: counts.map((n) => Number(((1000 * n) / elapsed).toFixed(1))),
        meanBatchMs: times.reduce((a, b) => a + b, 0) / times.length,
      };
    });
    console.log(name, stats);
    assert.ok(stats.counts.every((n) => n > 1));
  }
  const finalNative = await glyphCalls.jsonValue();
  assert.deepEqual(finalNative.svgCreations, [], "Interaction recreated hidden SVG elements");
  assert.deepEqual(finalNative.svgBlobs, [], "Interaction serialized SVG layers");
  await glyphCalls.dispose();
  await page.getByText("SVG", { exact: true }).click();
  await page.waitForFunction(() => !document.querySelector("canvas"));
  assert.equal(await editor.locator(":scope > svg").count(), 1);
  assert.deepEqual(errors, []);
  console.log("Canvas parity, animation, hit testing, synchronization and switching passed");
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
