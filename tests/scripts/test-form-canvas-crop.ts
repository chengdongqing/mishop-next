import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import type {} from "./fixtures/form-canvas-crop";
const work = mkdtempSync(join(tmpdir(), "mishop-form-canvas-crop-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "app.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/form-canvas-crop.tsx",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({
    deviceScaleFactor: 2,
    viewport: { width: 1050, height: 800 },
  });
  page.setDefaultTimeout(15000);
  page.on("pageerror", (err) => console.error(err));
  await page.addScriptTag({ path: js });
  const select = page.getByRole("button", { name: "Select", exact: true });
  const mount = async (scenario: Parameters<Window["mountCrop"]>[0]) => {
    await page.evaluate((scenario) => window.mountCrop(scenario), scenario);
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll("button")).some(
        (button) => button.textContent?.trim() === "Select" && !button.disabled,
      ),
    );
    assert.equal(
      await page.locator(".ant-modal-body canvas").count(),
      1,
      "single native canvas editor",
    );
    assert.equal(await page.locator(".ant-modal-body img").count(), 0, "no DOM image overlay");
    assert.equal(
      await page.locator(".ant-modal-body .ReactCrop").count(),
      0,
      "legacy cropper not mounted",
    );
  };
  const read = () => page.evaluate(() => window.cropResult());
  await mount("host");
  await select.click();
  await page.waitForFunction(() => !!window.cropResult().crop);
  const host = (await read()).crop!;
  assert.deepEqual(host, { left: 100, top: 50, width: 1800, height: 900 });
  assert.equal(
    (await read()).effectCalls,
    0,
    "private host upload must not process the local image",
  );
  await mount("host");
  const canvas = page.locator(".ant-modal-body canvas");
  await canvas.hover();
  await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  });
  const box = (await canvas.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + box.width / 50, box.y + box.height / 2, {
    steps: 4,
  });
  await page.mouse.up();
  await select.click();
  await page.waitForFunction(() => !!window.cropResult().crop);
  const movedHost = (await read()).crop!;
  assert.ok(
    movedHost.left > host.left && movedHost.left <= 200,
    `native drag updates original source coordinates: ${JSON.stringify(movedHost)}`,
  );
  assert.equal(movedHost.width, host.width);
  assert.equal(movedHost.height, host.height);
  assert.equal(movedHost.top, host.top, "horizontal drag does not alter vertical crop");
  await page.setViewportSize({ width: 900, height: 600 });
  await select.click();
  assert.deepEqual(
    (await read()).crop,
    movedHost,
    "viewport resizing keeps authored crop coordinates",
  );
  // The form uses the exact same screen-space minimum as avatar cropping.
  await mount("host");
  await canvas.hover();
  await page.evaluate(async () => {
    await Promise.allSettled(document.getAnimations().map((animation) => animation.finished));
  });
  const smallBox = (await canvas.boundingBox())!;
  const scale = (smallBox.width - 16) / 2000;
  const point = (x: number, y: number) =>
    page.mouse.move(smallBox.x + 8 + x * scale, smallBox.y + 8 + y * scale, { steps: 5 });
  await point(100, 50);
  await page.mouse.down();
  await point(1900, 950);
  await page.mouse.up();
  await select.click();
  await page.waitForFunction(() => !!window.cropResult().crop);
  const minimum = (await read()).crop!;
  assert.ok(
    Math.abs(minimum.height * scale - 16) < 1,
    "form minimum height matches avatar 16 CSS px",
  );
  assert.ok(Math.abs(minimum.width * scale - 32) < 1, "form 2:1 ratio preserved at shared minimum");
  await mount("host-too-small");
  await select.click();
  await page.getByText("裁剪范围或图片分辨率不符合要求").waitFor();
  assert.equal((await read()).crop, undefined);
  await mount("local");
  await select.click();
  await page.waitForFunction(() => !!window.cropResult().file);
  const local = await read();
  assert.equal(local.effectCalls, 1);
  assert.ok(local.file?.name.endsWith(".webp"));
  assert.equal(local.file?.type, "image/webp");
  assert.deepEqual([local.file?.width, local.file?.height], [800, 800]);
  // Custom shape is preview-only: output remains rectangular, not cut out.
  assert.ok(
    local.file!.left[0] > 240 &&
      local.file!.left[3] === 255 &&
      local.file!.right[2] > 240 &&
      local.file!.right[3] === 255,
  );
  await mount("local-too-small");
  await select.click();
  await page.getByText(/minimum resolution requirement/).waitFor();
  assert.equal((await read()).file, undefined);
  await mount("effects");
  await select.click();
  await page.getByText("效果处理错误").waitFor();
  assert.equal((await read()).file, undefined);
  console.log(
    "Native form CropModal: original-coordinate host upload, drag, responsive resize, WebP 800px local export, preview shape, minimum sizes, effects passed.",
    { host, movedHost, local },
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
