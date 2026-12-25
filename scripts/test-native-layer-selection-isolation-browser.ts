import { seedFixtureArtwork } from "./native-rpc-fixture-db";
/** Actual committed renders in native MiShop design editor. Run only with the
 * guarded isolated MySQL fixture and synthetic authenticated admin session. */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN;
const token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN;
const db = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (
  process.env.MISHOP_NATIVE_TEST !== "1" ||
  process.env.MISHOP_EDITOR_PROFILE_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !token ||
  !db
)
  throw Error("Requires isolated native editor fixture");
const database = new URL(db);
if (
  database.protocol !== "mysql:" ||
  database.hostname !== "127.0.0.1" ||
  database.pathname !== "/mishop_test" ||
  !database.port ||
  database.port === "3306"
)
  throw Error("Requires disposable fixture DB");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await context.addCookies([
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
await context.route("**/*", (route) =>
  route
    .request()
    .url()
    .startsWith(origin + "/") || /^(blob|data):/.test(route.request().url())
    ? route.continue()
    : route.abort(),
);
const page = await context.newPage();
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
  const state = window as Window & {
    __nativeSelectionCounts?: Record<string, number>;
    __REACT_DEVTOOLS_GLOBAL_HOOK__?: unknown;
  };
  state.__nativeSelectionCounts = counts;
  state.__REACT_DEVTOOLS_GLOBAL_HOOK__ = {
    supportsFiber: true,
    renderers,
    inject(renderer: unknown) {
      const id = renderers.size + 1;
      renderers.set(id, renderer);
      return id;
    },
    onCommitFiberRoot(_renderer: unknown, root: { current: Fiber }) {
      const next = new Map<string, Fiber>();
      function walk(fiber?: Fiber) {
        if (!fiber) return;
        const type = fiber.type;
        const name =
          typeof type === "function"
            ? type.name
            : type && typeof type === "object" && "type" in type && typeof type.type === "function"
              ? type.type.name
              : undefined;
        let key: string | undefined;
        if ((name === "SortableLayer" || name === "ArtworkLayer") && fiber.memoizedProps?.layer)
          key = `${name}:${fiber.memoizedProps.layer.id}`;
        else if (name === "LayerTree" || name === "ArtworkCanvas" || name === "ArtworkLayers")
          key = name;
        if (key) {
          next.set(key, fiber);
          if (previous.get(key) !== fiber && (fiber.flags ?? 0) & 1)
            counts[key] = (counts[key] ?? 0) + 1;
        }
        walk(fiber.child);
        walk(fiber.sibling);
      }
      walk(root.current);
      if (next.size) previous = next;
    },
    onCommitFiberUnmount() {},
    onPostCommitFiberRoot() {},
  };
});
try {
  const layers = Array.from({ length: 60 }, (_, i) => ({
    id: i + 1,
    layer_id: i + 1,
    title: `Profile ${i + 1}`,
    pid: 0,
    type: "color",
    index_layer: i + 1,
    index_preview: i + 1,
    visible: true,
    selectable: true,
    tools: {
      left: 25 + (i % 10) * 72,
      top: 25 + Math.floor(i / 10) * 72,
      width: 40,
      height: 40,
      angle: 0,
      originX: "left",
      originY: "top",
      fill: "#c40",
    },
    property: { base_color: { option: 0, layerDefaultEnable: true, colorOption: 2 } },
  }));
  const id = await seedFixtureArtwork({
    name: "Selection render isolation synthetic",
    categoryId: 1,
    width: 800,
    height: 800,
    style: "PNG-RGB",
    document: { version: 1, templates: [{ id: 1, tid: 1, name: "Profile", sort: 1, layers }] },
  });
  await page.goto(origin + "/admin/customization/artworks/" + id);
  const row = (id: number) =>
    page.getByRole("button", { name: `选择图层 Profile ${id}`, exact: true });
  await row(60).waitFor({ timeout: 45000 });
  await page.waitForFunction(() => {
    const c = (window as Window & { __nativeSelectionCounts?: Record<string, number> })
      .__nativeSelectionCounts;
    return (
      !!c &&
      Object.keys(c).filter((k) => k.startsWith("SortableLayer:")).length === 60 &&
      Object.keys(c).filter((k) => k.startsWith("ArtworkLayer:")).length === 60
    );
  });
  const counts = () =>
    page.evaluate(() => ({
      ...(window as Window & { __nativeSelectionCounts?: Record<string, number> })
        .__nativeSelectionCounts,
    }));
  await page.waitForTimeout(250);
  const results: unknown[] = [];
  async function step(
    label: string,
    perform: () => Promise<unknown>,
    expectedRows: number[],
    expectedCanvas: number[],
    selected: number[],
  ) {
    const before = await counts();
    await perform();
    for (const id of [58, 59, 60])
      await page.waitForFunction(
        ({ id, active }) =>
          document
            .querySelector(`[aria-label="选择图层 Profile ${id}"]`)
            ?.getAttribute("aria-pressed") === String(active),
        { id, active: selected.includes(id) },
      );
    await page.waitForTimeout(180);
    const after = await counts();
    const changed = (prefix: string) =>
      Object.keys(after)
        .filter((k) => k.startsWith(prefix + ":") && after[k] > (before[k] ?? 0))
        .map((k) => Number(k.split(":")[1]))
        .sort((a, b) => a - b);
    const rowChanges = changed("SortableLayer"),
      canvasChanges = changed("ArtworkLayer");
    const tree = (after.LayerTree ?? 0) - (before.LayerTree ?? 0),
      canvas = (after.ArtworkCanvas ?? 0) - (before.ArtworkCanvas ?? 0);
    results.push({
      label,
      rowChanges,
      canvasChanges,
      treeContainerRenders: tree,
      canvasContainerRenders: canvas,
    });
    assert.deepEqual(
      rowChanges,
      [...expectedRows].sort((a, b) => a - b),
      `${label}: unrelated sidebar commit`,
    );
    assert.deepEqual(
      canvasChanges,
      [...expectedCanvas].sort((a, b) => a - b),
      `${label}: unrelated artwork layer commit`,
    );
    assert.equal(tree, 0, `${label}: tree container must not render for selection`);
    assert.equal(canvas, 0, `${label}: canvas shell must not render for selection`);
  }
  await step("none → single", () => row(60).click(), [60], [60], [60]);
  await step("single → other single", () => row(59).click(), [59, 60], [59, 60], [59]);
  await step(
    "single → multi",
    () => row(58).click({ modifiers: ["Control"] }),
    [58],
    [59],
    [58, 59],
  );
  await step("multi toggle", () => row(58).click({ modifiers: ["Control"] }), [58], [], [59]);
  await step("escape", () => page.keyboard.press("Escape"), [59], [], []);
  assert.deepEqual(errors, []);
  console.log(
    JSON.stringify({ layers: 60, selectionTransitions: results, pageErrors: errors }, null, 2),
  );
} finally {
  await browser.close();
}
