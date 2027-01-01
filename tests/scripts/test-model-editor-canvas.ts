/** Actual model Canvas integration including one visible surface and model
 * hit-tested perspective/mask/rectangle controls with no SVG or DOM hit boxes. */
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { chromium } from "playwright-core";
import sharp from "sharp";
import {
  mockupHomography,
  projectMockupPoint,
} from "../../src/modules/customization/native-mockup-perspective";
const work = mkdtempSync(join(tmpdir(), "mishop-model-canvas-"));
const browser = await chromium.launch({
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  headless: true,
  args:
    process.env.MISHOP_MODEL_NO_WEBGL === "1"
      ? ["--disable-webgl"]
      : ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"],
});
try {
  const js = join(work, "demo.js");
  execFileSync("node_modules/.bin/esbuild", [
    "tests/scripts/fixtures/model-editor-canvas.tsx",
    "--bundle",
    "--loader:.svg=dataurl",
    "--platform=browser",
    "--outfile=" + js,
    `--define:process.env.NODE_ENV=${JSON.stringify(process.env.MISHOP_MODEL_REACT_DEV === "1" ? "development" : "production")}`,
    '--define:process.env.NEXT_PUBLIC_DEBUG_MODE="false"',
    "--define:process.env={}",
  ]);
  const page = await browser.newPage({ deviceScaleFactor: 2 });
  page.setDefaultTimeout(10000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route("http://localhost/", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
  );
  await page.goto("http://localhost/");
  await page.addStyleTag({
    content:
      readFileSync(join(work, "demo.css"), "utf8") + "\n#model [data-id]>div{position:absolute;}",
  });
  await page.addScriptTag({ path: js });
  await page.locator("#model canvas[data-model-composition-canvas]").waitFor();
  assert(
    await page.locator('[data-editor-engine-segment] input[value="canvas"]').first().isChecked(),
    "new model editor defaults to Canvas",
  );
  console.log("Default actual model engine: Canvas");
  await page.getByText("SVG", { exact: true }).first().click();
  const svgRef = page.locator("#model svg use");
  await svgRef.waitFor();
  assert.equal(await svgRef.getAttribute("href"), "#artwork_42_model");
  const svgPixel = async () =>
    await sharp(await page.locator("#model").screenshot())
      .extract({ left: 360, top: 280, width: 1, height: 1 })
      .removeAlpha()
      .raw()
      .toBuffer();
  const svg = await svgPixel();
  assert.ok(
    svg[1] > svg[0] + 80 && svg[1] > svg[2] + 40,
    "SVG must show actual local draft even when ambient source is Canvas",
  );
  const svgCalls = await page.evaluateHandle(() => {
    const calls = { count: 0 };
    const create = document.createElementNS;
    document.createElementNS = function (
      this: Document,
      ns: string | null,
      name: string,
      ...args: unknown[]
    ) {
      if (ns === "http://www.w3.org/2000/svg") calls.count++;
      return Reflect.apply(create, this, [ns, name, ...args]);
    } as typeof document.createElementNS;
    return calls;
  });
  const backendCalls = await page.evaluateHandle(() => {
    const calls = { gpuContexts: 0, gpuDraws: 0, meshTriangles: 0 };
    const getContext = HTMLCanvasElement.prototype.getContext;
    HTMLCanvasElement.prototype.getContext = function (
      this: HTMLCanvasElement,
      type: string,
      ...args: unknown[]
    ) {
      if (type === "webgl") calls.gpuContexts++;
      return Reflect.apply(getContext, this, [type, ...args]);
    } as typeof getContext;
    const drawArrays = WebGLRenderingContext.prototype.drawArrays;
    WebGLRenderingContext.prototype.drawArrays = function (
      this: WebGLRenderingContext,
      ...args: Parameters<typeof drawArrays>
    ) {
      calls.gpuDraws++;
      return Reflect.apply(drawArrays, this, args);
    };
    const drawImage = CanvasRenderingContext2D.prototype.drawImage;
    CanvasRenderingContext2D.prototype.drawImage = function (
      this: CanvasRenderingContext2D,
      ...args: unknown[]
    ) {
      if (this.globalCompositeOperation === "copy") calls.meshTriangles++;
      return Reflect.apply(drawImage, this, args);
    } as typeof drawImage;
    return calls;
  });
  await page.getByText("Canvas", { exact: true }).click();
  const canvas = page.locator("#model canvas[data-model-composition-canvas]");
  await canvas.waitFor();
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>(
      "#model canvas[data-model-composition-canvas]",
    );
    return (
      c?.width === 612 &&
      c.height === 552 &&
      c.getContext("2d")!.getImageData(206, 206, 1, 1).data[0] === 255 &&
      c.getContext("2d")!.getImageData(456, 376, 1, 1).data[1] === 170
    );
  });
  const assertSingle = async () => {
    assert.equal(await page.locator("#model canvas").count(), 1);
    assert.equal(
      await page
        .locator(
          "#model img,#model svg,#model [data-id],#model [data-editor-mask-control],#model [data-editor-perspective-control],#model [data-editor-rect-control]",
        )
        .count(),
      0,
    );
  };
  await assertSingle();
  assert.equal((await svgCalls.jsonValue()).count, 0);
  const pixel = (x: number, y: number) =>
    canvas.evaluate(
      (c, p) =>
        Array.from(
          (c as HTMLCanvasElement).getContext("2d")!.getImageData(p.x + 96, p.y + 96, 1, 1).data,
        ),
      { x, y },
    );
  assert.deepEqual(await pixel(64, 110), [255, 255, 255, 255]);
  assert.deepEqual(await pixel(220, 110), [0, 0, 255, 255]);
  assert.deepEqual(await pixel(360, 280), [0, 170, 51, 255]);
  assert.deepEqual(
    await pixel(10, 10),
    [254, 208, 50, 255],
    "Background raster belongs to main canvas",
  );
  const alphaPixel = await pixel(30, 280);
  assert.equal(alphaPixel[0], 255);
  assert.ok(
    alphaPixel[1] >= 126 && alphaPixel[1] <= 129 && alphaPixel[2] >= 126 && alphaPixel[2] <= 129,
  );
  // The switch must change the actual computation, not just the label. No
  // new WebGL context or drawArrays is allowed while explicitly in 2D mode.
  const noWebGL = process.env.MISHOP_MODEL_NO_WEBGL === "1";
  const gpu = page.getByRole("button", { name: /GPU/ });
  await gpu.waitFor();
  assert.equal(await gpu.getAttribute("aria-pressed"), "true");
  const beforeGPU = await backendCalls.jsonValue();
  assert.ok(beforeGPU.gpuContexts > 0, "Expected native projector to attempt a WebGL context");
  if (noWebGL) assert.ok(beforeGPU.meshTriangles > 0 && beforeGPU.gpuDraws === 0);
  else assert.ok(beforeGPU.gpuDraws > 0 && beforeGPU.meshTriangles === 0);
  await gpu.click();
  await page.getByRole("menuitem", { name: /GPU/ }).click();
  assert.equal(await gpu.getAttribute("aria-pressed"), "false");
  assert.equal(
    await page.locator("#ambient-gpu").textContent(),
    "false",
    "Temporary override must not affect surrounding preview",
  );
  await page.waitForFunction(([calls, triangles]) => calls.meshTriangles > triangles, [
    backendCalls,
    beforeGPU.meshTriangles,
  ] as const);
  const cpu = await backendCalls.jsonValue();
  assert.equal(cpu.gpuContexts, beforeGPU.gpuContexts);
  assert.equal(cpu.gpuDraws, beforeGPU.gpuDraws);
  assert.deepEqual(await pixel(220, 110), [0, 0, 255, 255]);
  await gpu.click();
  await page.getByRole("menuitem", { name: /GPU/ }).click();
  assert.equal(await gpu.getAttribute("aria-pressed"), "true");
  if (noWebGL) {
    await page.waitForFunction(([calls, triangles]) => calls.meshTriangles > triangles, [
      backendCalls,
      cpu.meshTriangles,
    ] as const);
    assert.equal((await backendCalls.jsonValue()).gpuDraws, 0);
  } else {
    await page.waitForFunction(([calls, draws]) => calls.gpuDraws > draws, [
      backendCalls,
      cpu.gpuDraws,
    ] as const);
    assert.equal((await backendCalls.jsonValue()).meshTriangles, cpu.meshTriangles);
    assert.ok(
      (await backendCalls.jsonValue()).gpuContexts > cpu.gpuContexts,
      "GPU context recreated after explicit off/on",
    );
  }
  assert.deepEqual(await pixel(220, 110), [0, 0, 255, 255]);
  console.log("Model GPU toggle real calls", {
    initial: beforeGPU,
    cpu,
    reenabled: await backendCalls.jsonValue(),
  });
  await backendCalls.dispose();
  const drag = async (x: number, y: number, dx: number, dy: number) => {
    const box = (await canvas.boundingBox())!;
    await page.mouse.move(box.x + 48 + x, box.y + 48 + y);
    await page.mouse.down();
    await page.mouse.move(box.x + 48 + x + dx, box.y + 48 + y + dy, { steps: 5 });
    await page.mouse.up();
  };
  const read = async (id: string) => JSON.parse((await page.locator("#" + id).textContent())!);
  const perspectiveBefore = await read("perspective");
  await drag(150, 30, -15, 7);
  const perspective = await read("perspective");
  assert.notDeepEqual(perspective, perspectiveBefore, "Native perspective handle did not change");
  assert.equal(perspective.tr.x, 105);
  assert.equal(perspective.tr.y, 7);
  await page.getByText("Edit mask").click();
  const prevMask = await read("mask");
  const maskCorner = projectMockupPoint(mockupHomography(120, 100, perspective), {
    x: prevMask.left,
    y: prevMask.top,
  });
  await drag(30 + maskCorner.x, 30 + maskCorner.y, 20, 10);
  assert.notDeepEqual(await read("mask"), prevMask);
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>(
      "#model canvas[data-model-composition-canvas]",
    )!;
    const pixel = c.getContext("2d")!.getImageData(182, 182, 1, 1).data;
    return pixel[0] === 255 && pixel[1] === 255 && pixel[2] === 255;
  });
  await assertSingle();
  assert.equal((await svgCalls.jsonValue()).count, 0);
  await gpu.click();
  await page.getByRole("menuitem", { name: /GPU/ }).click();
  assert.equal(await gpu.getAttribute("aria-pressed"), "false");
  await page.getByText("SVG", { exact: true }).click();
  assert.equal(await gpu.count(), 0);
  await svgRef.waitFor();
  const svgAgain = await svgPixel();
  assert.ok(svgAgain[1] > svgAgain[0] + 80 && svgAgain[1] > svgAgain[2] + 40);
  assert.equal(await canvas.count(), 0);
  assert.deepEqual(await read("perspective"), perspective);
  await page.getByText("Canvas", { exact: true }).click();
  await canvas.waitFor();
  assert.equal(
    await gpu.getAttribute("aria-pressed"),
    "false",
    "Local GPU choice survives SVG/Canvas switching",
  );
  await gpu.click();
  await page.getByRole("menuitem", { name: /GPU/ }).click();
  await page.getByText("Edit rectangle").click();
  await assertSingle();
  const before = await read("rect");
  await drag(before.left + before.width / 2, before.top + before.height / 2, 18, 10);
  const moved = await read("rect");
  assert.notEqual(moved.left, before.left);
  await drag(moved.left + moved.width - 2, moved.top + moved.height - 2, 18, 13);
  const resized = await read("rect");
  assert.ok(resized.width > moved.width);
  await drag(resized.left + resized.width / 2, resized.top - 19, 28, 25);
  assert.notEqual((await read("rect")).angle, resized.angle, "Native rotation failed");
  await page.getByText("Show guides").click();
  await page.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>(
      "#model canvas[data-model-composition-canvas]",
    )!;
    const p = c.getContext("2d")!.getImageData(292, 196, 1, 1).data;
    return p[0] > 200 && p[1] < 150 && p[2] > 80 && p[3] > 0;
  });
  // Select the independent print layer through the same main Canvas hit test.
  const box = (await canvas.boundingBox())!;
  await page.mouse.click(box.x + 48 + 190, box.y + 48 + 140);
  await page.waitForFunction(() => document.querySelector("#selected")?.textContent === "2");
  await assertSingle();
  assert.deepEqual(errors, []);
  console.log(
    "One model Canvas verified: SVG source parity, background, opacity, mask, perspective, grid/guides, native drag/resize/rotate and layer selection",
  );
  await svgCalls.dispose();
  // Exercise production MockupCanvas selection (initially null) and its reactive
  // computed context, rather than injecting a preselected LayerControl.
  const actual = await browser.newPage({ deviceScaleFactor: 2 });
  actual.setDefaultTimeout(10000);
  const actualErrors: string[] = [];
  actual.on("pageerror", (e) => actualErrors.push(e.message));
  await actual.route("http://localhost/?actual", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
  );
  await actual.goto("http://localhost/?actual");
  await actual.addStyleTag({
    content:
      readFileSync(join(work, "demo.css"), "utf8") +
      `
    #actual-model [data-editor-viewport]{position:relative;flex:1;overflow:auto;padding:50px;box-sizing:border-box;}
    #actual-model [data-editor-canvas-surface]{z-index:1;overflow:hidden}
    :root{--editor-selection:#be4900;}
  `,
  });
  await actual.addScriptTag({ path: js });
  await actual.getByText("Canvas", { exact: true }).click();
  const actualCanvas = actual.locator("#actual-model canvas[data-model-composition-canvas]");
  await actualCanvas.waitFor();
  const selectionPixels = () =>
    actualCanvas.evaluate((c) => {
      const canvas = c as HTMLCanvasElement;
      const data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === 190 && data[i + 1] === 73 && data[i + 2] === 0 && data[i + 3] === 255)
          count++;
      return count;
    });
  await actual.waitForFunction(
    () => document.querySelector<HTMLCanvasElement>("#actual-model canvas")!.width > 300,
  );
  assert.equal(await selectionPixels(), 0);
  const checkControl = async (label: string, id: string) => {
    await actual.getByText(label, { exact: true }).click();
    await actual.waitForFunction(
      (id) => document.querySelector("#actual-selected")?.textContent === id,
      id,
    );
    await actual.waitForFunction(() => {
      const c = document.querySelector<HTMLCanvasElement>("#actual-model canvas")!;
      const data = c.getContext("2d")!.getImageData(0, 0, c.width, c.height).data;
      let count = 0;
      for (let i = 0; i < data.length; i += 4)
        if (data[i] === 190 && data[i + 1] === 73 && data[i + 2] === 0 && data[i + 3] === 255)
          count++;
      return count > 20;
    });
    assert.equal(await actual.locator("#actual-model canvas").count(), 1);
    assert.equal(
      await actual.locator("#actual-model [data-editor-rect-control],#actual-model svg").count(),
      0,
    );
  };
  await checkControl("Select print layer", "2");
  await checkControl("Select mask", "1");
  // Perspective has white handles with shadows, no selection-colored outline.
  await actual.getByText("Clear selection", { exact: true }).click();
  await actual.waitForFunction(
    () => document.querySelector("#actual-selected")?.textContent === "",
  );
  await actual.waitForTimeout(100);
  const handleBefore = await actualCanvas.evaluate((c) => {
    const canvas = c as HTMLCanvasElement;
    const ratio = canvas.width / canvas.clientWidth,
      zoom = (canvas.clientWidth - 96) / 210;
    const x = Math.round((48 + 30 * zoom - 10) * ratio),
      y = Math.round((48 + 30 * zoom - 10) * ratio);
    const pixels = canvas
      .getContext("2d")!
      .getImageData(x, y, Math.round(20 * ratio), Math.round(20 * ratio)).data;
    return {
      x,
      y,
      width: Math.round(20 * ratio),
      checksum: Array.from(pixels).reduce((sum, p) => sum + p, 0),
    };
  });
  await actual.getByText("Select perspective", { exact: true }).click();
  await actual.waitForFunction((spot) => {
    const c = document.querySelector<HTMLCanvasElement>("#actual-model canvas")!;
    const p = c.getContext("2d")!.getImageData(spot.x, spot.y, spot.width, spot.width).data;
    return Math.abs(Array.from(p).reduce((sum, p) => sum + p, 0) - spot.checksum) > 100;
  }, handleBefore);
  const actualBox = (await actualCanvas.boundingBox())!;
  const actualZoom = (actualBox.width - 96) / 210;
  await actual.mouse.move(actualBox.x + 48 + 30 * actualZoom, actualBox.y + 48 + 30 * actualZoom);
  await actual.waitForFunction(
    () =>
      document.querySelector<HTMLCanvasElement>("#actual-model canvas")!.style.cursor === "grab",
  );
  await actual.getByText("Clear selection", { exact: true }).click();
  await actual.waitForFunction(
    () => document.querySelector("#actual-selected")?.textContent === "",
  );
  await actual.waitForTimeout(100);
  assert.equal(await selectionPixels(), 0);
  // Actual shared viewport: outside pad clicks clear selection (including
  // alternate model controls) but the whole gesture must start on blank.
  const actualState = async () =>
    JSON.parse((await actual.locator("#actual-state").textContent())!);
  const actualSelected = async () => await actual.locator("#actual-selected").textContent();
  // Genuine backend switches must retain either the previous valid image or
  // newly completed target on every display frame, with no lingering clone.
  for (const target of ["SVG", "Canvas", "SVG", "Canvas"]) {
    const observations = await actual
      .getByText(target, { exact: true })
      .evaluate(async (button) => {
        const host = document.querySelector<HTMLElement>("#actual-model [data-editor-viewport]")!;

        const frames: { snapshot: boolean; visible: boolean; canvasReady: boolean }[] = [];
        let stop = false;
        const frame = () => {
          const snapshot = host.querySelector<HTMLElement>("[data-renderlattice-transition]");
          const roots = Array.from(host.children).filter(
            (el) => !el.hasAttribute("data-renderlattice-transition"),
          ) as HTMLElement[];
          const visible = roots.some(
            (el) =>
              Number(getComputedStyle(el).opacity) !== 0 && !!el.querySelector("svg,canvas,img"),
          );
          const canvas = host.querySelector<HTMLCanvasElement>(
            "canvas[data-model-composition-canvas]",
          );
          const snapshotCanvas = snapshot?.querySelector<HTMLCanvasElement>("canvas");
          const oldPixels =
            !snapshotCanvas ||
            snapshotCanvas
              .getContext("2d")!
              .getImageData(
                Math.floor(snapshotCanvas.width / 2),
                Math.floor(snapshotCanvas.height / 2),
                1,
                1,
              ).data[3] > 0;
          frames.push({
            snapshot: !!snapshot && oldPixels,
            visible,
            canvasReady: !!canvas?.dataset.ready,
          });
          if (!stop) requestAnimationFrame(frame);
        };
        requestAnimationFrame(frame);
        (button as HTMLElement).click();
        await new Promise((r) => setTimeout(r, 400));
        stop = true;
        return frames;
      });
    assert(observations.length > 1);
    assert(
      observations.every((f) => f.snapshot || f.visible),
      target + " no visual gap",
    );
    await actual.waitForFunction(
      () => !document.querySelector("#actual-model [data-renderlattice-transition]"),
    );
    console.log(
      "model atomic switch",
      target,
      observations.length,
      observations.filter((f) => f.snapshot).length,
    );
  }

  const board = actual.locator("#actual-model [data-editor-canvas-surface]");
  const dragOnActual = async (x: number, y: number, dx: number, dy: number) => {
    await actual.mouse.move(x, y);
    await actual.mouse.down();
    await actual.mouse.move(dx, dy, { steps: 8 });
    await actual.mouse.up();
  };
  const resetActual = async (kind: "rectangle" | "mask" | "perspective") => {
    await actual.getByText("Reset " + kind, { exact: true }).click();
    await actual.waitForFunction(
      () => document.querySelector("#actual-selected")?.textContent === "1",
    );
    await actual.waitForTimeout(100);
  };
  for (const engine of ["SVG", "Canvas", "Canvas DOM", "Canvas overlay"]) {
    const dom = engine === "SVG" || engine === "Canvas DOM";
    if (engine === "Canvas DOM") {
      const before = await actualState();
      const surface = await actualCanvas.elementHandle();
      await actual.getByRole("button", { name: /GPU/ }).click();
      await actual.getByRole("menuitem", { name: /HTML 控件层|HTML Control Layer/ }).click();
      assert.equal(await surface!.evaluate((el) => el.isConnected), true);
      assert.deepEqual(await actualState(), before);
    } else if (engine === "Canvas overlay") {
      const before = await actualState();
      const surface = await actualCanvas.elementHandle();
      await actual.getByRole("button", { name: /GPU/ }).click();
      await actual.getByRole("menuitem", { name: /Canvas 控件层|Canvas Control Layer/ }).click();
      const overlay = actual.locator(
        "#actual-model canvas[data-editor-controls-canvas][data-ready]",
      );
      await overlay.waitFor();
      assert.equal(await surface!.evaluate((el) => el.isConnected), true);
      assert.deepEqual(await actualState(), before);
      assert.equal(await actual.locator("#actual-model [data-editor-rect-control]").count(), 0);
      assert.equal(await actual.locator("#actual-model canvas").count(), 2);
      await actual.getByRole("button", { name: /GPU/ }).click();
      const checked = async (name: RegExp) =>
        (await actual.getByRole("menuitem", { name }).getAttribute("class"))?.includes(
          "ant-dropdown-menu-item-selected",
        );
      assert.ok(await checked(/Canvas 控件层|Canvas Control Layer/));
      assert.ok(!(await checked(/HTML 控件层|HTML Control Layer/)));
      assert.ok(await checked(/GPU/));
      await actual.keyboard.press("Escape");
    } else await actual.getByText(engine, { exact: true }).click();
    await resetActual("rectangle");
    if (engine === "Canvas overlay") {
      await actual.waitForTimeout(160);
      assert.equal(
        await selectionPixels(),
        0,
        "model content does not contain separate control chrome",
      );
      const painted = await actual
        .locator("#actual-model canvas[data-editor-controls-canvas]")
        .evaluate((el) => {
          const canvas = el as HTMLCanvasElement,
            data = canvas.getContext("2d")!.getImageData(0, 0, canvas.width, canvas.height).data;
          let count = 0;
          for (let i = 0; i < data.length; i += 4)
            if (data[i] === 190 && data[i + 1] === 73 && data[i + 2] === 0 && data[i + 3] === 255)
              count++;
          return count;
        });
      assert.ok(painted > 20, "model separate canvas contains selection chrome");
    }
    const s = (await board.boundingBox())!;
    const zoom = s.width / 210;
    const blank = { x: s.x - 25, y: s.y + 90 * zoom };
    await actual.mouse.click(blank.x, blank.y);
    assert.equal(await actualSelected(), "", engine + " clear padded workspace");
    await resetActual("rectangle");
    await actual.getByRole("textbox", { name: "Model setting" }).fill("value");
    assert.equal(await actualSelected(), "1", engine + " settings preserve selection");
    const rectControl = dom
      ? await actual.locator("#actual-model [data-editor-rect-control]").boundingBox()
      : null;
    await dragOnActual(
      rectControl ? rectControl.x + rectControl.width / 2 : s.x + 90 * zoom,
      rectControl ? rectControl.y + rectControl.height / 2 : s.y + 80 * zoom,
      s.x - 20,
      s.y + 90 * zoom,
    );
    assert.equal(await actualSelected(), "1", engine + " preserve outside drag");
    assert.notEqual((await actualState()).rect.left, 30);
    await resetActual("rectangle");
    const resize = dom
      ? (await actual.locator('#actual-model [data-editor-resize="nw"]').boundingBox())!
      : { x: s.x + 30 * zoom - 5, y: s.y + 30 * zoom - 5, width: 14, height: 14 };
    await dragOnActual(
      resize.x + resize.width / 2,
      resize.y + resize.height / 2,
      s.x - 22,
      s.y - 15,
    );
    assert.equal(await actualSelected(), "1", engine + " preserve outside resize");
    assert.notEqual((await actualState()).rect.width, 120);
    await resetActual("rectangle");
    const rotation = dom
      ? (await actual.locator("#actual-model [data-editor-rotate]").boundingBox())!
      : { x: s.x + 90 * zoom - 9, y: s.y + 30 * zoom - 28, width: 18, height: 18 };
    await dragOnActual(
      rotation.x + rotation.width / 2,
      rotation.y + rotation.height / 2,
      s.x + 140 * zoom,
      s.y - 15,
    );
    assert.equal(await actualSelected(), "1", engine + " preserve outside rotation");
    assert.notEqual((await actualState()).rect.angle, 0, engine + " applied rotation");
    await resetActual("perspective");
    const perspectiveHandle = dom
      ? (await actual.locator('#actual-model [data-editor-perspective-point="tl"]').boundingBox())!
      : { x: s.x + 30 * zoom - 7, y: s.y + 30 * zoom - 7, width: 14, height: 14 };
    await dragOnActual(
      perspectiveHandle.x + perspectiveHandle.width / 2,
      perspectiveHandle.y + perspectiveHandle.height / 2,
      s.x - 18,
      s.y - 12,
    );
    assert.equal(await actualSelected(), "1", engine + " preserve perspective drag");
    assert.notEqual((await actualState()).perspective.tl.x, 0, engine + " applied perspective");
    assert.equal((await actualState()).perspectiveEditing, true);
    if (engine === "Canvas DOM") {
      const outside = (await actual.locator('[data-editor-perspective-point="tl"]').boundingBox())!;
      const x = outside.x + outside.width / 2;
      const y = outside.y + outside.height / 2;
      assert.ok(x < s.x && y < s.y, "perspective handle outside artboard");
      const before = (await actualState()).perspective.tl.x;
      await dragOnActual(x, y, x - 15, y - 10);
      assert.notEqual((await actualState()).perspective.tl.x, before, "regrab outside perspective");
    }
    if (engine === "Canvas overlay") {
      const p = (await actualState()).perspective.tl;
      const x = s.x + (30 + p.x) * zoom,
        y = s.y + (30 + p.y) * zoom;
      assert.ok(x < s.x && y < s.y, "outside perspective control on separate Canvas");
      const overlay = actual.locator("#actual-model canvas[data-editor-controls-canvas]");
      const hit = await overlay.evaluate((el, { x, y }) => document.elementFromPoint(x, y) === el, {
        x,
        y,
      });
      assert.ok(hit);
      await actual.mouse.move(x, y);
      await actual.waitForFunction(
        () =>
          document.querySelector<HTMLCanvasElement>(
            "#actual-model canvas[data-editor-controls-canvas]",
          )?.style.cursor === "grab",
      );
      await dragOnActual(x, y, x + 12, y + 9);
      assert.notEqual(
        (await actualState()).perspective.tl.x,
        p.x,
        "separate-surface perspective regrab",
      );
    }
    await actual.mouse.click(blank.x, blank.y);
    assert.equal(await actualSelected(), "");
    assert.equal((await actualState()).perspectiveEditing, false);
    assert.equal((await actualState()).perspectiveEnabled, true);
    await resetActual("mask");
    const maskHandle = dom
      ? (await actual.locator('#actual-model [data-editor-mask-resize="tl"]').boundingBox())!
      : { x: s.x + 2 * zoom - 7, y: s.y + 2 * zoom - 7, width: 14, height: 14 };
    await dragOnActual(
      maskHandle.x + maskHandle.width / 2,
      maskHandle.y + maskHandle.height / 2,
      s.x - 18,
      s.y - 12,
    );
    assert.equal(await actualSelected(), "1", engine + " preserve outside mask drag");
    assert.notEqual((await actualState()).mask.left, 10, engine + " applied mask");
    assert.equal((await actualState()).maskEditing, true);
    if (engine === "Canvas DOM") {
      const outside = (await actual.locator('[data-editor-mask-resize="tl"]').boundingBox())!;
      const x = outside.x + outside.width / 2;
      const y = outside.y + outside.height / 2;
      assert.ok(x < s.x && y < s.y, "mask handle outside artboard");
      const before = (await actualState()).mask.left;
      await dragOnActual(x, y, x + 15, y + 10);
      assert.notEqual((await actualState()).mask.left, before, "regrab outside mask");
    }
    await actual.mouse.click(blank.x, blank.y);
    assert.equal(await actualSelected(), "");
    assert.equal((await actualState()).maskEditing, false);
    assert.equal((await actualState()).maskEnabled, true);
    await resetActual("rectangle");
    await actual.mouse.move(blank.x, blank.y);
    await actual.mouse.down();
    await actual.mouse.move(blank.x, blank.y + 50, { steps: 4 });
    await actual.mouse.move(blank.x, blank.y, { steps: 4 });
    await actual.mouse.up();
    assert.equal(await actualSelected(), "1", engine + " fold-back workspace drag must not clear");
    await actual.mouse.click(blank.x, blank.y);
    assert.equal(await actualSelected(), "");
    await actual.mouse.click(s.x + 90 * zoom, s.y + 80 * zoom);
    assert.equal(
      await actualSelected(),
      "1",
      engine +
        " reselect content: " +
        (await actual.evaluate(
          ({ x, y }) => document.elementFromPoint(x, y)?.outerHTML.slice(0, 400),
          { x: s.x + 90 * zoom, y: s.y + 80 * zoom },
        )),
    );
    console.log(
      engine,
      "actual model viewport blank / controls / mask / perspective / fold-back gestures verified",
    );
  }
  const rect = actual.locator("#actual-model [data-editor-rect-control]");
  await actual.getByText("SVG", { exact: true }).click();
  assert.equal(await actual.getByRole("button", { name: /GPU/ }).count(), 0);
  await actual.getByText("Canvas", { exact: true }).click();
  const overlay = actual.locator("#actual-model canvas[data-editor-controls-canvas]");
  await overlay.waitFor();
  await actual.getByRole("button", { name: /GPU/ }).click();
  await actual.getByRole("menuitem", { name: /Canvas 控件层|Canvas Control Layer/ }).click();
  await overlay.waitFor({ state: "detached" });
  await rect.waitFor({ state: "detached" });
  assert.equal(await actualSelected(), "1");
  await actualCanvas.waitFor();
  assert.deepEqual(actualErrors, []);
  await actual.close();
  // The real production provider exposes only the engine selector; independent
  // controls are the default without any diagnostic context or menu.
  const prod = await browser.newPage({ deviceScaleFactor: 2 });
  const prodErrors: string[] = [];
  prod.on("pageerror", (e) => prodErrors.push(e.message));
  await prod.route("http://localhost/?production-default", (route) =>
    route.fulfill({ contentType: "text/html", body: '<!doctype html><div id="app"></div>' }),
  );
  await prod.goto("http://localhost/?production-default");
  await prod.addStyleTag({
    content:
      readFileSync(join(work, "demo.css"), "utf8") +
      "#actual-model [data-editor-viewport]{position:relative;flex:1;overflow:auto;padding:50px;box-sizing:border-box;} #actual-model [data-editor-canvas-surface]{z-index:1;overflow:hidden} :root{--editor-selection:#be4900;}",
  });
  await prod.addScriptTag({ path: js });
  const prodMain = prod.locator("#actual-model canvas[data-model-composition-canvas]");
  const prodControls = prod.locator(
    "#actual-model canvas[data-editor-controls-canvas][data-ready]",
  );
  await prodMain.waitFor();
  await prodControls.waitFor();
  assert.equal(await prod.getByRole("button", { name: /GPU/ }).count(), 0);
  assert.equal(
    await prod.locator('[data-editor-engine-segment] input[value="canvas"]').isChecked(),
    true,
  );
  assert.equal(await prod.locator("#actual-model canvas").count(), 2);
  await prod.getByText("Select print layer", { exact: true }).click();
  await prod.waitForFunction(() => {
    const c = document.querySelector<HTMLCanvasElement>(
      "#actual-model canvas[data-editor-controls-canvas]",
    );
    return (
      !!c &&
      c
        .getContext("2d")!
        .getImageData(0, 0, c.width, c.height)
        .data.some((v, i) => i % 4 === 3 && v > 0)
    );
  });
  await prod.getByText("SVG", { exact: true }).click();
  await prod.locator("#actual-model [data-editor-rect-control]").waitFor();
  await prod.getByText("Canvas", { exact: true }).click();
  await prodControls.waitFor();
  assert.equal(await prod.locator("#actual-model canvas").count(), 2);
  assert.deepEqual(prodErrors, []);
  await prod.close();
  console.log(
    "Production default model: independent Canvas controls, no GPU/menu selector, SVG switch preserved",
  );

  console.log(
    "Actual MockupCanvas: initial unselected, sidebar reactive print selection, mask/perspective handles and clearing selection verified",
  );
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}
