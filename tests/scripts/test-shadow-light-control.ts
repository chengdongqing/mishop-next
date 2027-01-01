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
    "tests/scripts/fixtures/shadow-light-control.tsx",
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
  const filter = async (id: number) =>
    page
      .locator(`#svg [data-layer^="${id}-"] feDropShadow`)
      .first()
      .evaluate((el) => ({
        dx: Number(el.getAttribute("dx")),
        dy: Number(el.getAttribute("dy")),
        floodOpacity: Number(el.getAttribute("flood-opacity") ?? 1),
        blur: Number(el.getAttribute("stdDeviation")),
        color: el.getAttribute("flood-color"),
      }));
  const near = (a: number, b: number, tolerance = 0.1) =>
    assert.ok(Math.abs(a - b) < tolerance, `${a} != ${b}`);
  const canvasCalls = () =>
    page.evaluate(
      () =>
        Reflect.get(window, "shadowCalls") as {
          x: number;
          y: number;
          blur: number;
          color: string;
        }[],
    );
  const open = async (id: number) => {
    await page.mouse.move(980, 800);
    await page.getByRole("tooltip").first().waitFor({ state: "hidden" });
    await page.getByText("Layer " + id, { exact: true }).click();
    await page.waitForFunction((id) => Reflect.get(window, "selectedShadowLayer")() === id, id);
    const trigger = page.getByRole("button", { name: "Shadow", exact: true });
    const slider = page.getByRole("slider", { name: "Light direction" });
    await slider.waitFor({ state: "hidden" });
    await trigger.click();
    await slider.waitFor();
  };
  for (let id = 1; id <= 4; id++) {
    console.log("Testing layer", id);
    const initial = await filter(id),
      before = await state(id);
    near(initial.dx, -8);
    near(initial.dy, 13);
    assert.equal(initial.floodOpacity, 1);
    assert.equal(initial.blur, 4);
    assert.equal(initial.color, "#9c3820");
    assert.equal(before.tools.shadowLighting.power, 100);
    await open(id);
    assert.equal(await page.getByLabel("Horizontal offset", { exact: true }).count(), 0);
    assert.equal(await page.getByLabel("Vertical offset", { exact: true }).count(), 0);
    const intensity = page.getByRole("slider", { name: "Light intensity" });
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll('[role="slider"][aria-label="Light intensity"]')).some(
        (el) => el.getAttribute("aria-valuenow") === "100" && el.getBoundingClientRect().width > 0,
      ),
    );
    assert.equal(await intensity.getAttribute("aria-valuenow"), "100");
    await page.evaluate(() => Reflect.get(window, "clearShadowCalls")());
    await intensity.focus();
    await intensity.press("ArrowLeft");
    await page.waitForFunction(
      (id) => Reflect.get(window, "shadowState")(id).tools.shadowLighting?.power === 99,
      id,
    );
    const migrated = await filter(id),
      local = await state(id);
    near(migrated.dx, initial.dx);
    near(migrated.dy, initial.dy);
    near(migrated.floodOpacity, 0.99);
    near(local.tools.shadowLighting.distance, Math.hypot(-8, 13), 0.001);
    // Light elevation = 90 makes the cast offset vanish on both SVG and Canvas.
    const elevation = page.getByRole("slider", { name: "Light elevation" });
    await elevation.focus();
    await elevation.press("End");
    await page.waitForFunction(
      (id) => Reflect.get(window, "shadowState")(id).tools.shadowLighting?.elevation === 90,
      id,
    );
    const overhead = await filter(id);
    near(overhead.dx, 0);
    near(overhead.dy, 0);
    await page.waitForFunction(() =>
      Reflect.get(window, "shadowCalls").some(
        (v: { x: number; y: number }) => Math.abs(v.x) < 0.1 && Math.abs(v.y) < 0.1,
      ),
    );
    // Direction and low height produce a leftward world projection for both
    // image and rotated glyph layers. Read actual drawImage shadow properties.
    await page.evaluate(() => Reflect.get(window, "clearShadowCalls")());
    await elevation.press("Home");
    const direction = page.getByRole("slider", { name: "Light direction" });
    await direction.focus();
    await direction.press("Home");
    await page.waitForFunction(
      (id) => Reflect.get(window, "shadowState")(id).tools.shadowLighting?.angle === 0,
      id,
    );
    const expected = -Math.hypot(-8, 13) * 3;
    await page.waitForFunction(
      (x) =>
        Reflect.get(window, "shadowCalls").some(
          (v: { x: number; y: number }) => Math.abs(v.x - x) < 0.2 && Math.abs(v.y) < 0.2,
        ),
      expected,
    );
    const projected = await filter(id),
      paint = await state(id);
    near(projected.dx, paint.paint.dx);
    near(projected.dy, paint.paint.dy);
    const call = (await canvasCalls()).find(
      (v) => Math.abs(v.x - expected) < 0.2 && Math.abs(v.y) < 0.2,
    )!;
    near(call.blur, 8, 0.1);
    near(Number(call.color.match(/,\s*([0-9.]+)\)$/)?.[1]), 0.99, 0.015);
    assert.equal(projected.color, initial.color);
    assert.equal(projected.blur, initial.blur);
    // Close panel, then select next layer.
    await page.getByRole("button", { name: "Shadow", exact: true }).click();
  }
  await open(1);
  const prior = await state(1);
  const follow = page.getByRole("switch", { name: "Follow global lighting" });
  await follow.click();
  await page.waitForFunction(
    () => Reflect.get(window, "shadowState")(1).tools.shadowFollowLight === true,
  );
  assert.equal(await page.getByRole("slider", { name: "Light direction" }).count(), 0);
  const following = await filter(1);
  near(following.floodOpacity, 0.72);
  await follow.click();
  await page.getByRole("slider", { name: "Light direction" }).waitFor();
  assert.deepEqual((await state(1)).tools.shadowLighting, prior.tools.shadowLighting);
  const restored = await filter(1);
  near(restored.dx, prior.paint.dx);
  near(restored.dy, prior.paint.dy);
  await page.getByRole("button", { name: "Shadow", exact: true }).click();
  // Actual global control changes only the following layer.
  await open(2);
  await page.getByRole("switch", { name: "Follow global lighting" }).click();
  await page.getByRole("button", { name: "Shadow", exact: true }).click();
  const independent = await filter(1);
  await page.getByRole("button", { name: "Global lighting", exact: true }).click();
  const globalIntensity = page.getByRole("slider", { name: "Light intensity" });
  await globalIntensity.focus();
  await globalIntensity.press("Home");
  await page.waitForFunction(() => Reflect.get(window, "shadowState")(2).light.power === 0);
  assert.equal((await filter(2)).floodOpacity, 0);
  assert.deepEqual(await filter(1), independent);
  assert.deepEqual(errors, []);
  console.log(
    "Unified lighting, real controls and native SVG/Canvas shadows verified for image, text, curve, paragraph, plus global isolation",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
