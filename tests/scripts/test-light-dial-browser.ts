import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
const work = mkdtempSync(join(tmpdir(), "mishop-shadow-light-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/light-dial.tsx",
    "--bundle",
    "--platform=browser",
    "--loader:.svg=dataurl",
    "--outfile=" + js,
    '--define:process.env.NODE_ENV="production"',
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({
    viewport: { width: 1000, height: 850 },
    deviceScaleFactor: 1,
  });
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  page.on("pageerror", (e) => {
    errors.push(e.message);
    console.error(e.message);
  });
  await page.setContent('<!doctype html><div id="app"></div>');
  await page.addStyleTag({ content: readFileSync(join(work, "demo.css"), "utf8") });
  await page.addScriptTag({ path: js });
  await page.waitForFunction(() => document.querySelectorAll("canvas[data-ready]").length === 2);
  const state = (id: number) => page.evaluate((id) => Reflect.get(window, "shadowState")(id), id);
  const near = (a: number, b: number, tolerance = 0.1) =>
    assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
  const waitPaint = async (id: number, checkCalls = true) => {
    const expected = (await state(id)).worldPaint;
    await page.waitForFunction(
      ({ id, expected }) => {
        const el = document.querySelector(`#svg [data-layer^="${id}-"] feDropShadow`);
        return (
          el &&
          Math.abs(Number(el.getAttribute("dx")) - expected.dx) < 0.2 &&
          Math.abs(Number(el.getAttribute("dy")) - expected.dy) < 0.2
        );
      },
      { id, expected },
    );
    if (!checkCalls) return;
    await page.waitForFunction(
      ({ dx, dy }) =>
        Reflect.get(window, "shadowCalls").some(
          (v: { x: number; y: number }) => Math.abs(v.x - dx) < 0.4 && Math.abs(v.y - dy) < 0.4,
        ),
      expected,
    );
  };
  const dial = page.getByRole("button", { name: "Drag to aim the light" });
  async function aim(angle: number, elevation: number) {
    await dial.waitFor();
    await dial.scrollIntoViewIfNeeded();
    await page.waitForTimeout(350);
    const b = (await dial.boundingBox())!;
    const radius = ((90 - elevation) / 90) * 0.42 * b.width;
    const radians = (angle * Math.PI) / 180;
    await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      b.x + b.width / 2 + radius * Math.cos(radians),
      b.y + b.height / 2 + radius * Math.sin(radians),
      { steps: 12 },
    );
    await page.mouse.up();
  }
  const shadow = page.getByRole("button", { name: "Shadow", exact: true });
  const follow = page.getByRole("switch", { name: "Follow global lighting" });
  for (let id = 1; id <= 4; id++) {
    await page.getByRole("button", { name: "Layer " + id, exact: true }).click();
    await shadow.click();
    await dial.waitFor();
    const previous = (await state(id)).tools.shadowLighting;
    await page.evaluate(() => Reflect.get(window, "flushLightHistory")());
    await page.evaluate(() => Reflect.get(window, "clearShadowCalls")());
    await aim(90, 45);
    const final = (await state(id)).tools.shadowLighting;
    console.log("Final direction", id, final);
    near(final.angle, 90, 2);
    near(final.elevation, 45, 2);
    near(final.power, previous.power);
    near(final.distance, previous.distance);
    await waitPaint(id);
    await page.evaluate(() => Reflect.get(window, "undoLight")());
    assert.deepEqual((await state(id)).tools.shadowLighting, previous);
    await page.evaluate(() => Reflect.get(window, "redoLight")());
    assert.deepEqual((await state(id)).tools.shadowLighting, final);
    await dial.focus();
    await dial.press("ArrowUp");
    near((await state(id)).tools.shadowLighting.elevation, final.elevation + 5);
    if (id === 1) {
      await follow.click();
      await dial.waitFor({ state: "hidden" });
      await follow.click();
      await dial.waitFor();
    }
    await shadow.click();
    await dial.waitFor({ state: "hidden" });
    console.log("Dial, undo/redo, keyboard, SVG/Canvas layer", id);
  }
  await page.mouse.move(990, 820);
  await page.getByRole("tooltip").first().waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Layer 1", exact: true }).click();
  await shadow.click();
  await follow.click();
  await shadow.click();
  const global = page.getByRole("button", { name: "Global lighting", exact: true });
  await global.click();
  await dial.waitFor();
  const independent = (await state(2)).tools.shadowLighting;
  await page.evaluate(() => Reflect.get(window, "clearShadowCalls")());
  const previousCanvas = await page
    .locator("#canvas canvas")
    .first()
    .evaluate((el: HTMLCanvasElement) => el.toDataURL());
  await aim(270, 60);
  const gl = (await state(1)).light;
  near(gl.angle, 270, 2);
  near(gl.elevation, 60, 2);
  assert.deepEqual((await state(2)).tools.shadowLighting, independent);
  await waitPaint(1, false);
  await page.waitForFunction(
    (previous) =>
      document.querySelector<HTMLCanvasElement>("#canvas canvas")?.toDataURL() !== previous,
    previousCanvas,
  );
  for (const dark of [false, true]) {
    await page.evaluate((d) => Reflect.get(window, "setLightFixtureDark")(d), dark);
    await page.waitForTimeout(250);
    const css = await page.getByRole("slider", { name: "Light direction" }).evaluate((el) => {
      const root = el.closest(".ant-slider")!;
      return {
        handle: getComputedStyle(el, "::after").boxShadow,
        rail: getComputedStyle(root.querySelector(".ant-slider-rail")!).backgroundColor,
        track: getComputedStyle(root.querySelector(".ant-slider-track")!).backgroundColor,
      };
    });
    console.log(dark ? "Dark" : "Light", css);
    if (dark) {
      assert.match(css.handle, /255, 180, 125|255, 203, 158/);
      assert.equal(css.rail, "rgb(100, 106, 117)");
      assert.match(css.track, /220, 130, 77|255, 180, 125/);
    }
    if (process.env.LIGHT_DIAL_SCREENSHOTS)
      await page.screenshot({
        path: join(
          process.env.LIGHT_DIAL_SCREENSHOTS,
          dark ? "mishop-dark.png" : "mishop-light.png",
        ),
      });
  }
  await global.click();
  await page.mouse.move(990, 820);
  await page.getByRole("tooltip").first().waitFor({ state: "hidden" });
  await page.getByRole("button", { name: "Layer 2", exact: true }).click();
  await page.getByRole("button", { name: "Gold foil", exact: true }).click();
  await page.getByRole("switch", { name: "Use global lighting" }).click();
  await dial.waitFor();
  await aim(0, 30);
  const material = (await state(2)).tools.material;
  near(material.lighting.angle, 0, 2);
  near(material.lighting.elevation, 30, 2);
  await page.getByRole("switch", { name: "Use global lighting" }).click();
  await dial.waitFor({ state: "hidden" });
  // Real touch pointer events use the same grouped editor operation.
  const touchPage = await browser.newPage({
    viewport: { width: 1000, height: 850 },
    hasTouch: true,
    isMobile: true,
  });
  await touchPage.setContent(
    '<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><div id="app"></div>',
  );
  await touchPage.addStyleTag({ content: readFileSync(join(work, "demo.css"), "utf8") });
  await touchPage.addScriptTag({ path: js });
  await touchPage.waitForFunction(
    () => document.querySelectorAll("canvas[data-ready]").length === 2,
  );
  await touchPage.getByRole("button", { name: "Global lighting", exact: true }).tap();
  const touchDial = touchPage.getByRole("button", { name: "Drag to aim the light" });
  await touchDial.waitFor();
  await touchPage.waitForTimeout(350);
  const b = (await touchDial.boundingBox())!;
  const center = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const cdp = await touchPage.context().newCDPSession(touchPage);
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [center] });
  for (let i = 1; i <= 6; i++)
    await cdp.send("Input.dispatchTouchEvent", {
      type: "touchMove",
      touchPoints: [{ x: center.x + (21 * i) / 6, y: center.y }],
    });
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  const touchLight = (await touchPage.evaluate(() => Reflect.get(window, "shadowState")(1))).light;
  near(touchLight.angle, 0, 3);
  near(touchLight.elevation, 45, 3);
  await touchPage.evaluate(() => Reflect.get(window, "undoLight")());
  assert.deepEqual((await touchPage.evaluate(() => Reflect.get(window, "shadowState")(1))).light, {
    angle: 225,
    elevation: 45,
    power: 72,
  });
  await touchPage.close();
  assert.deepEqual(errors, []);
  console.log("Global, independent material and dark slider contrast verified");
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
