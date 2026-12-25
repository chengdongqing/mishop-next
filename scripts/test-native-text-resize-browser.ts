import { seedFixtureArtwork } from "./native-rpc-fixture-db";
/** One guarded actual editor browser; no real database/account. */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN;
const token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN;
const rawDb = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (
  process.env.MISHOP_NATIVE_TEST !== "1" ||
  process.env.MISHOP_TEXT_RESIZE_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !token ||
  !rawDb
)
  throw Error("Use isolated editor fixture only");
const db = new URL(rawDb);
if (db.hostname !== "127.0.0.1" || db.pathname !== "/mishop_test" || !db.port || db.port === "3306")
  throw Error("Use disposable DB");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking", "--renderer-process-limit=2"],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 950 } });
await context.addCookies([
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
await context.route("**/*", (r) =>
  r
    .request()
    .url()
    .startsWith(origin + "/") || /^(blob|data):/.test(r.request().url())
    ? r.continue()
    : r.abort(),
);
const page = await context.newPage();
page.setDefaultTimeout(12000);
page.setDefaultNavigationTimeout(90000);
const errors: string[] = [];
page.on("pageerror", (e) => errors.push(e.message));
await page.addInitScript(() => {
  type Fiber = {
    type?: unknown;
    memoizedProps?: { layer?: { id: number } };
    child?: Fiber;
    sibling?: Fiber;
    flags?: number;
  };
  const counts: Record<string, number> = {};
  let previous = new Map<string, Fiber>();
  const renderers = new Map<number, unknown>();
  const w = window as Window & {
    __textResizeCounts?: Record<string, number>;
    __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown;
  };
  w.__textResizeCounts = counts;
  w.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers,
    inject(r: unknown) {
      const id = renderers.size + 1;
      renderers.set(id, r);
      return id;
    },
    onCommitFiberRoot(_r: unknown, root: { current: Fiber }) {
      const next = new Map<string, Fiber>();
      function walk(f?: Fiber) {
        if (!f) return;
        const t = f.type;
        const name =
          typeof t === "function"
            ? t.name
            : t && typeof t === "object" && "type" in t && typeof t.type === "function"
              ? t.type.name
              : undefined;
        if (name === "ArtworkLayer" && f.memoizedProps?.layer) {
          const k = String(f.memoizedProps.layer.id);
          next.set(k, f);
          if (previous.get(k) !== f && (f.flags ?? 0) & 1) counts[k] = (counts[k] ?? 0) + 1;
        }
        walk(f.child);
        walk(f.sibling);
      }
      walk(root.current);
      if (next.size) previous = next;
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
  };
});
try {
  const text = (id: number, align: string, family: string) => ({
    id,
    layer_id: id,
    pid: 0,
    type: "text",
    title: "Proof " + id,
    index_layer: id,
    index_preview: id,
    visible: true,
    selectable: true,
    tools: {
      left: align === "left" ? 180 : align === "right" ? 1100 : 640,
      top: 170 + id * 100,
      width: 500,
      height: 105,
      angle: 0,
      originX: "center",
      originY: "center",
      fontSize: 75,
      fontFamily: family,
      fontType: 1,
      fontUrl: "",
      text: "Glyph fjQy",
      fill: "#000",
      textAlign: align,
      strokeEnable: true,
      stroke: "#111",
      strokeWidth: 2,
    },
    property: { base_text: { text: "Glyph fjQy", option: 1 }, individuation_text: { option: 0 } },
  });
  const paragraph = {
    id: 4,
    layer_id: 4,
    pid: 0,
    type: "paragraph",
    title: "Proof 4",
    index_layer: 4,
    index_preview: 4,
    visible: true,
    selectable: true,
    tools: {
      left: 120,
      top: 100,
      width: 750,
      height: 240,
      angle: 0,
      originX: "left",
      originY: "top",
      fontSize: 45,
      fontSizeMode: "auto",
      fontFamily: "Georgia",
      fontType: 1,
      fontUrl: "",
      text: "alpha beta gamma delta epsilon zeta eta theta",
      fill: "#111",
      textAlign: "center",
      lineHeight: 1.5,
    },
    property: {
      base_paragraph: { text: "alpha beta gamma delta epsilon zeta eta theta" },
      individuation_paragraph: { option: 0 },
    },
  };
  const neon = {
    id: 5,
    layer_id: 5,
    pid: 0,
    type: "neon",
    title: "Proof 5",
    index_layer: 5,
    index_preview: 5,
    visible: true,
    selectable: true,
    tools: {
      left: 150,
      top: 470,
      width: 620,
      height: 160,
      angle: 0,
      originX: "left",
      originY: "top",
      fontSize: 70,
      fontSizeMode: "auto",
      fontFamily: "Arial",
      fontType: 1,
      fontUrl: "",
      text: "Neon glow",
      fill: "#fff",
      strokeEnable: true,
      stroke: "#d852f2",
      strokeWidth: 8,
      textAlign: "center",
      lineHeight: 1.5,
    },
    property: {
      neon: {
        text: "Neon glow",
        colors: [{ id: 1, color: "#fff", name: "White" }],
        colorCategory: 1,
      },
    },
  };
  const id = await seedFixtureArtwork({
    name: "Synthetic text sizing proof",
    categoryId: 1,
    width: 1600,
    height: 1200,
    style: "PNG-RGB",
    document: {
      version: 1,
      templates: [
        {
          id: 1,
          tid: 1,
          name: "Proof",
          sort: 1,
          layers: [
            text(1, "center", "Arial"),
            text(2, "left", "Georgia"),
            text(3, "right", "Times New Roman"),
            paragraph,
            neon,
          ],
        },
      ],
    },
  });
  // Deliberate delay of one authorized local GET to observe first-load skeleton.
  let skeletonSeen = false;
  await page.route("**/admin/customization/artworks/" + id, async (r) => {
    if (!r.request().headers()["next-action"]) return r.continue();
    await new Promise((resolve) => setTimeout(resolve, 1200));
    await r.continue();
  });
  const navigation = await page.goto(origin + "/admin/customization/artworks/" + id, {
    waitUntil: "domcontentloaded",
  });
  assert.equal(navigation?.status(), 200, "native editor first-load route failed");
  try {
    await page.locator("[data-admin-skeleton]").first().waitFor({ timeout: 8000 });
    skeletonSeen = true;
  } catch {}
  assert.deepEqual(errors, [], "native first-render errors");
  await page.locator("svg[data-artwork-canvas]").waitFor({ timeout: 20000 });
  await page.unroute("**/admin/customization/artworks/" + id);
  const row = (n: number) => page.getByRole("button", { name: "选择图层 Proof " + n, exact: true });
  const control = page.locator('[class*="rect_control"]').first();
  const handle = control.locator('[class*="point_item"]').nth(1);
  const snap = async (n: number) =>
    page.evaluate((n) => {
      const g = document.querySelector<SVGGElement>(
        'svg[data-artwork-canvas] g[data-layer^="' + n + '-"]',
      )!;
      const box = g.querySelector('rect[class*="layerItem"]') as SVGRectElement;
      const b = box.getBoundingClientRect();
      const svg = g.ownerSVGElement!;
      const scale = svg.getBoundingClientRect().width / svg.viewBox.baseVal.width;
      const texts = Array.from(g.querySelectorAll("text")).filter(
        (t) => t.textContent?.trim() && Number(t.getAttribute("font-size")) > 0,
      );
      const ink = texts.map((t) => {
        const bb = t.getBBox(),
          matrix = t.getScreenCTM()!;
        const points = [bb.x, bb.x + bb.width].flatMap((x) =>
          [bb.y, bb.y + bb.height].map((y) => new DOMPoint(x, y).matrixTransform(matrix)),
        );
        const stroke =
          t.getAttribute("stroke") && t.getAttribute("stroke") !== "none"
            ? (Number(t.getAttribute("stroke-width") || 0) * scale) / 2
            : 0;
        return {
          left: Math.min(...points.map((p) => p.x)) - stroke,
          right: Math.max(...points.map((p) => p.x)) + stroke,
          top: Math.min(...points.map((p) => p.y)) - stroke,
          bottom: Math.max(...points.map((p) => p.y)) + stroke,
        };
      });
      return {
        font: Number(texts.at(-1)?.getAttribute("font-size") || 0),
        lines: texts.at(-1)?.querySelectorAll("tspan").length || 0,
        width: Number(box.getAttribute("width")),
        height: Number(box.getAttribute("height")),
        scale,
        overflow:
          Math.max(
            0,
            ...ink.map((i) =>
              Math.max(b.left - i.left, i.right - b.right, b.top - i.top, i.bottom - b.bottom),
            ),
          ) / scale,
        inkCount: ink.length,
      };
    }, n);
  const counts = () =>
    page.evaluate(() => ({
      ...(window as Window & { __textResizeCounts?: Record<string, number> }).__textResizeCounts,
    }));
  const drag = async (n: number, width: number, height: number) => {
    const before = await snap(n);
    const p = await handle.boundingBox();
    assert.ok(p, "resize handle missing");
    const a = await counts();
    await page.mouse.move(p.x + p.width / 2, p.y + p.height / 2);
    await page.mouse.down();
    await page.mouse.move(
      p.x + p.width / 2 + (width - before.width) * before.scale,
      p.y + p.height / 2 + (height - before.height) * before.scale,
      { steps: 5 },
    );
    await page.mouse.up();
    await page.waitForTimeout(120);
    const after = await snap(n);
    const b = await counts();
    const unrelated = Object.keys(b).filter((k) => k !== String(n) && (b[k] ?? 0) > (a[k] ?? 0));
    assert.deepEqual(unrelated, [], "unrelated ArtworkLayer committed");
    assert.ok(after.font > 0, JSON.stringify(after));
    assert.ok(after.overflow <= 1, JSON.stringify({ n, after }));
    console.log(
      JSON.stringify({
        n,
        before,
        after,
        activeCommits: (b[String(n)] ?? 0) - (a[String(n)] ?? 0),
        unrelated,
      }),
    );
    return after;
  };
  for (const n of [1, 2, 3]) {
    await row(n).click();
    await handle.waitFor();
    const start = await snap(n);
    const enlarged = await drag(n, 740, 155.4);
    assert.ok(enlarged.font > start.font, JSON.stringify({ n, start, enlarged }));
    if (n === 1) {
      await page.getByRole("button", { name: /撤销\(/ }).click();
      await page.waitForTimeout(100);
      assert.equal((await snap(n)).font, start.font);
      await page.getByRole("button", { name: /重做\(/ }).click();
      await page.waitForTimeout(100);
      assert.equal((await snap(n)).font, enlarged.font);
    }
  }
  await row(4).click();
  await handle.waitFor();
  const tall = await drag(4, 360, 700);
  assert.ok(tall.lines >= 3);
  const short = await drag(4, 720, 100);
  assert.ok(short.font < tall.font);
  const restored = await drag(4, 360, 700);
  assert.ok(Math.abs(restored.font - tall.font) <= 1, JSON.stringify({ tall, restored }));
  await row(5).click();
  await handle.waitFor();
  const small = await drag(5, 420, 120);
  const large = await drag(5, 820, 260);
  assert.ok(large.font > small.font);
  assert.deepEqual(errors, []);
  console.log(JSON.stringify({ PASS: true, skeletonSeen, errors }));
} finally {
  await browser.close();
}
