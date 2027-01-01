/** Real avatar upload + shared canvas crop + WebP output. No upload request is sent. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
const work = mkdtempSync(join(tmpdir(), "mishop-avatar-crop-"));
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/avatar-crop.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({
    viewport: { width: 480, height: 760 },
    deviceScaleFactor: 2,
  });
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => {
    const events = { created: [] as string[], revoked: [] as string[] };
    Object.assign(window, { avatarObjectUrls: events });
    const create = URL.createObjectURL.bind(URL),
      revoke = URL.revokeObjectURL.bind(URL);
    URL.createObjectURL = (blob) => {
      const url = create(blob);
      events.created.push(url);
      return url;
    };
    URL.revokeObjectURL = (url) => {
      events.revoked.push(url);
      revoke(url);
    };
    const strokeRect = CanvasRenderingContext2D.prototype.strokeRect;
    CanvasRenderingContext2D.prototype.strokeRect = function (x, y, width, height) {
      if (
        this.canvas.hasAttribute("data-native-crop-canvas") &&
        this.strokeStyle === "#ffffff" &&
        this.getLineDash().length === 0
      ) {
        Object.assign(window, { avatarCropRect: { x, y, width, height } });
      }
      strokeRect.call(this, x, y, width, height);
    };
  });
  await page.route("http://localhost/", (r) =>
    r.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
  );
  await page.goto("http://localhost/");
  await page.addStyleTag({
    content:
      readFileSync(join(work, "demo.css"), "utf8") +
      `body{margin:0;padding:16px;box-sizing:border-box} #avatar-editor button{margin:10px 4px;cursor:pointer}`,
  });
  await page.addScriptTag({ path: js });
  const urlEvents = () =>
    page.evaluate(
      () => Reflect.get(window, "avatarObjectUrls") as { created: string[]; revoked: string[] },
    );
  const upload = page.getByLabel("Upload avatar", { exact: true });
  const confirm = page.getByRole("button", { name: "Confirm", exact: true });
  const crop = page.getByLabel(/Avatar crop area/);
  const landscape = await sharp({
    create: { width: 1000, height: 600, channels: 3, background: "#e26110" },
  })
    .png()
    .toBuffer();
  await upload.setInputFiles({ name: "landscape.png", mimeType: "image/png", buffer: landscape });
  await crop.waitFor();
  await confirm.waitFor();
  await page.waitForFunction(
    () =>
      !Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
        (b) => b.textContent?.trim() === "Confirm",
      )?.disabled,
  );
  assert.equal(await page.locator("#avatar-editor canvas").count(), 1);
  assert.equal(
    await page
      .locator("#avatar-editor svg image, #avatar-editor svg mask, #avatar-editor img")
      .count(),
    0,
  );
  assert.equal(await crop.evaluate((e) => e.tagName), "CANVAS");
  // Exercise the actual avatar panel: shrink to the configured 16 CSS-pixel
  // minimum, cross the fixed opposite corner, and reverse in the same gesture.
  type Selection = { x: number; y: number; width: number; height: number };
  const selection = () => page.evaluate(() => Reflect.get(window, "avatarCropRect") as Selection);
  const waitRect = (expected: Partial<Selection>) =>
    page.waitForFunction((expected) => {
      const actual = Reflect.get(window, "avatarCropRect") as Selection;
      return (
        !!actual &&
        Object.entries(expected).every(
          ([key, value]) => Math.abs(actual[key as keyof Selection] - value) <= 1.5,
        )
      );
    }, expected);
  await page.waitForFunction(() => !!Reflect.get(window, "avatarCropRect"));
  await crop.hover();
  const landscapeBounds = (await crop.boundingBox())!;
  const pointer = (x: number, y: number) =>
    page.mouse.move(landscapeBounds.x + x, landscapeBounds.y + y, { steps: 3 });
  const initial = await selection();
  await pointer(initial.x + initial.width, initial.y + initial.height);
  await page.mouse.down();
  await pointer(initial.x + 70, initial.y + 70);
  await page.mouse.up();
  await waitRect({ width: 70, height: 70 });
  let current = await selection();
  await pointer(current.x + current.width / 2, current.y + current.height / 2);
  await page.mouse.down();
  await pointer(landscapeBounds.width / 2, landscapeBounds.height / 2);
  await page.mouse.up();
  await waitRect({ x: landscapeBounds.width / 2 - 35, y: landscapeBounds.height / 2 - 35 });
  current = await selection();
  const fixedX = current.x + current.width,
    fixedY = current.y + current.height;
  await pointer(current.x, current.y);
  await page.mouse.down();
  await pointer(fixedX, fixedY);
  await waitRect({ width: 16, height: 16 });
  await pointer(fixedX + 32, fixedY + 32);
  await waitRect({ x: fixedX, y: fixedY, width: 32, height: 32 });
  assert.equal(await crop.evaluate((el) => (el as HTMLElement).style.cursor), "se-resize");
  await pointer(fixedX - 4, fixedY - 4);
  await waitRect({ x: fixedX - 16, y: fixedY - 16, width: 16, height: 16 });
  assert.equal(await crop.evaluate((el) => (el as HTMLElement).style.cursor), "nw-resize");
  await page.mouse.up();
  // The smallest square still has separately addressable corner handles.
  current = await selection();
  await pointer(current.x + current.width, current.y + current.height);
  await page.mouse.down();
  await pointer(current.x + 25, current.y + 25);
  await waitRect({ x: current.x, y: current.y, width: 25, height: 25 });
  await page.mouse.up();
  const first = await urlEvents();
  assert.ok(first.created.length >= 1);
  await page.getByRole("button", { name: "Upload again", exact: true }).click();
  await upload.waitFor();
  await page.waitForFunction(
    (url) =>
      (Reflect.get(window, "avatarObjectUrls") as { revoked: string[] }).revoked.includes(url),
    first.created[0],
  );
  // Original portrait consists of three natural-pixel horizontal color bands.
  // Moving the square up must select red, not a scaled display gutter.
  const portrait = await sharp({
    create: { width: 600, height: 1000, channels: 3, background: "#0033dd" },
  })
    .composite([
      {
        input: { create: { width: 600, height: 333, channels: 3, background: "#e51d29" } },
        top: 0,
        left: 0,
      },
      {
        input: { create: { width: 600, height: 334, channels: 3, background: "#10aa39" } },
        top: 333,
        left: 0,
      },
    ])
    .png()
    .toBuffer();
  await upload.setInputFiles({ name: "portrait.png", mimeType: "image/png", buffer: portrait });
  await crop.waitFor();
  await page.waitForFunction(
    () =>
      !Array.from(document.querySelectorAll<HTMLButtonElement>("button")).find(
        (b) => b.textContent?.trim() === "Confirm",
      )?.disabled,
  );
  const bounds = (await crop.boundingBox())!;
  assert.ok(bounds.width <= 360.5 && bounds.height <= 360.5, JSON.stringify(bounds));
  // Pointer drag from the center to the top, then use the advertised keyboard
  // resize/movement keys (both should update the exact same native selection).
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + bounds.height / 2);
  await page.mouse.down();
  await page.mouse.move(bounds.x + bounds.width / 2, bounds.y + 4, { steps: 10 });
  await page.mouse.up();
  await crop.focus();
  await page.keyboard.press("-");
  await page.keyboard.press("Shift+ArrowUp");
  await confirm.click();
  await page.waitForFunction(() => !!document.querySelector("#result")?.textContent);
  const result = JSON.parse((await page.locator("#result").textContent())!);
  assert.equal(result.type, "image/webp");
  assert.match(result.name, /\.webp$/);
  const bytes = Buffer.from(result.data.split(",")[1], "base64"),
    meta = await sharp(bytes).metadata();
  assert.equal(meta.format, "webp");
  assert.equal(meta.width, 360);
  assert.equal(meta.height, 360);
  const pixel = await sharp(bytes)
    .extract({ left: 180, top: 180, width: 1, height: 1 })
    .removeAlpha()
    .raw()
    .toBuffer();
  assert.ok(
    pixel[0] > pixel[1] + 100 && pixel[0] > pixel[2] + 100,
    `Expected red natural crop after drag: ${Array.from(pixel).join(",")}`,
  );
  const final = await urlEvents();
  assert.ok(
    final.created.every((url) => final.revoked.includes(url)),
    "Object URLs must be revoked on reselect and crop completion",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Avatar canvas crop verified: 16px minimum, separate tiny handles, corner crossing/reverse, upload/reset, pointer + keyboard selection, 360x360 WebP, natural aspect and object URL cleanup",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
