import { strict as assert } from "node:assert";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";

type Test = {
  draw: (name: string) => Promise<void>;
  pixel: (x: number, y: number) => number[];
  counters: () => { svgCreates: number; svgBlobs: number };
};
const work = mkdtempSync(join(tmpdir(), "mishop-native-image-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const script = join(work, "fixture.js");
  execFileSync(
    "node_modules/.bin/esbuild",
    [
      "tests/scripts/fixtures/native-image-paint.ts",
      "--bundle",
      "--platform=browser",
      '--define:process.env.NODE_ENV="production"',
      "--define:process.env={}",
      `--outfile=${script}`,
    ],
    { stdio: "inherit" },
  );
  const page = await browser.newPage();
  page.on("pageerror", (e) => console.error("Page error", e));
  await page.setContent("<body></body>");
  await page.addScriptTag({ path: script });
  const draw = (name: string) =>
    page.evaluate(
      (name) => (window as unknown as { nativeImageTest: Test }).nativeImageTest.draw(name),
      name,
    );
  const pixel = (x: number, y: number) =>
    page.evaluate(
      ([x, y]) => (window as unknown as { nativeImageTest: Test }).nativeImageTest.pixel(x, y),
      [x, y],
    );
  await draw("editor");
  assert.equal((await pixel(52, 42))[3], 0, "outside alpha mask");
  const blue = await pixel(75, 80),
    orange = await pixel(105, 80);
  assert.ok(blue[2] > 245 && blue[3] === 128, "flipped blue with layer opacity");
  assert.ok(orange[0] > 245 && orange[3] === 128, "flipped orange with layer opacity");
  await draw("reposition");
  assert.equal((await pixel(21, 21))[3], 0);
  assert.ok((await pixel(45, 60))[0] > 245);
  assert.ok((await pixel(75, 60))[2] > 245);
  await draw("shadow");
  assert.ok(
    (await pixel(97, 60))[0] > 245 && (await pixel(97, 60))[3] > 230,
    "shadow after alpha mask",
  );
  assert.equal((await pixel(21, 21))[3], 0);
  await draw("map");
  assert.deepEqual(await pixel(80, 70), [0, 255, 0, 128], "shared map marker and group alpha");
  assert.equal((await pixel(21, 21))[3], 0);
  await draw("text");
  assert.deepEqual(await pixel(55, 40), [255, 0, 0, 255], "first image glyph painted over second");
  assert.deepEqual(await pixel(75, 40), [0, 255, 0, 255]);
  await draw("color");
  assert.deepEqual(await pixel(100, 45), [170, 0, 204, 255]);
  assert.equal((await pixel(85, 60))[3], 0);
  await draw("overlay");
  assert.deepEqual(await pixel(80, 70), [255, 136, 0, 255]);
  assert.deepEqual(await pixel(80, 90), [0, 85, 255, 255]);
  await draw("rectangular");
  assert.equal((await pixel(18, 18))[3], 0);
  assert.equal((await pixel(50, 30))[3], 255);
  assert.equal((await pixel(101, 60))[3], 0);
  await draw("sharedReposition");
  // Opposite world rotations: corresponding frame-local pixels have identical colors.
  for (const [dx, dy] of [
    [-18, -18],
    [18, -18],
    [-18, 18],
    [18, 18],
    [0, 0],
  ]) {
    const a = await pixel(45 - dy, 80 + dx);
    const b = await pixel(180 + dy, 80 - dx);
    assert.ok(a[3] === 255 && b[3] === 255, "shared photo stays inside both masks");
    assert.ok(
      a.slice(0, 3).every((v, i) => Math.abs(v - b[i]) <= 8),
      `shared rotated photo mismatch: ${a.join(",")}/${b.join(",")}`,
    );
  }
  await draw("sharedClip");
  assert.equal((await pixel(40, 40))[3], 255);
  assert.equal((await pixel(40, 70))[3], 0);
  assert.deepEqual(
    await page.evaluate(() =>
      (window as unknown as { nativeImageTest: Test }).nativeImageTest.counters(),
    ),
    { svgCreates: 0, svgBlobs: 0 },
  );
  console.log(
    "Native image/color/reposition passed: editor flip and opacity, alpha mask, image reposition, shadows, shared map marker, image text, shared clip, color and overlay. No SVG creation or raster serialization.",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
