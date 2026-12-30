import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const origin = process.env.MISHOP_DYNAMIC_TEST_ORIGIN;
if (
  process.env.MISHOP_DYNAMIC_EDITOR_TEST !== "1" ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin ?? "")
)
  throw Error("isolated fixture required");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, locale: "zh-CN" });
  await page.context().addCookies([
    { name: "locale", value: "zh-CN", url: origin },
    { name: "theme", value: "light", url: origin },
  ]);
  await page.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(origin + "/") || /^(data|blob|about):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  await page.goto(origin + "/admin/products/dynamic-details/new");
  const editor = page.locator("[data-dynamic-page-editor]");
  await editor.waitFor({ timeout: 40000 });
  const source = editor.getByRole("textbox", { name: "源代码" });
  await source.fill("<p>short</p>");
  const rails = editor.locator("[data-code-scrollbar]");
  await page.waitForFunction(() => !document.querySelector("[data-code-scrollbar]"));
  const long = Array.from(
    { length: 180 },
    (_, i) => "<p>" + String(i).padStart(3, "0") + " " + "x".repeat(260) + "</p>",
  ).join("\n");
  const vertical = editor.locator('[data-code-scrollbar="vertical"]'),
    horizontal = editor.locator('[data-code-scrollbar="horizontal"]');
  const stats = (field) =>
    field.evaluate((el) => {
      const pre = el.parentElement.querySelector("pre"),
        gutter = el.closest("[data-dynamic-code-theme]").querySelector("[data-code-line-gutter]");
      return {
        x: el.scrollLeft,
        y: el.scrollTop,
        width: el.clientWidth,
        height: el.clientHeight,
        sw: el.scrollWidth,
        sh: el.scrollHeight,
        preX: pre.scrollLeft,
        preY: pre.scrollTop,
        gutterY: gutter.scrollTop,
        contentScroll: el.parentElement.scrollTop,
        caret: el.selectionStart,
      };
    });
  const reset = async (field) => {
    await field.evaluate((el) => {
      el.scrollTop = 0;
      el.scrollLeft = 0;
    });
    await page.waitForTimeout(100);
  };
  const drag = async (axis, fraction) => {
    const rail = axis === "vertical" ? vertical : horizontal;
    const box = await rail.boundingBox(),
      thumb = await rail.locator("[data-code-scroll-thumb]").boundingBox();
    assert.ok(box && thumb);
    const startX = thumb.x + thumb.width / 2,
      startY = thumb.y + thumb.height / 2;
    const travel = axis === "vertical" ? box.height - thumb.height : box.width - thumb.width;
    await page.mouse.move(startX, startY);
    await page.mouse.down();
    await page.mouse.move(
      startX + (axis === "horizontal" ? travel * fraction : 0),
      startY + (axis === "vertical" ? travel * fraction : 0),
      { steps: 8 },
    );
    await page.mouse.up();
  };
  const check = async (field, tag) => {
    await vertical.waitFor();
    await horizontal.waitFor();
    assert.equal(await rails.count(), 2);
    await reset(field);
    const start = await stats(field);
    assert.ok(start.sw > start.width && start.sh > start.height, JSON.stringify(start));
    await drag("vertical", 0.72);
    await page.waitForTimeout(100);
    console.log("VERTICAL", tag, JSON.stringify(await stats(field)));
    await drag("horizontal", 0.65);
    await page.waitForTimeout(100);
    console.log("HORIZONTAL", tag, JSON.stringify(await stats(field)));
    await page.waitForFunction(() => {
      const t = document.querySelector("[data-dynamic-source-input]");
      const pre = t.parentElement.querySelector("pre");
      const g = t.closest("[data-dynamic-code-theme]").querySelector("[data-code-line-gutter]");
      return (
        t.scrollTop > 100 &&
        t.scrollLeft > 100 &&
        Math.abs(t.scrollTop - pre.scrollTop) < 1 &&
        Math.abs(t.scrollLeft - pre.scrollLeft) < 1 &&
        Math.abs(t.scrollTop - g.scrollTop) < 1
      );
    });
    const moved = await stats(field);
    assert.equal(moved.caret, start.caret);
    assert.equal(moved.contentScroll, 0);
    assert.ok(moved.x > 100 && moved.y > 100);
    console.log("DRAG SCROLL PASS", tag, JSON.stringify(moved));
  };
  await source.fill(long);
  await check(source, "normal light");
  await editor.getByRole("button", { name: "全屏编辑", exact: true }).click();
  await check(source, "fullscreen light");
  await editor.getByRole("button", { name: "切换代码深色模式" }).click();
  await check(source, "fullscreen dark");
  await source.focus();
  await page.keyboard.press("Meta+Equal");
  await check(source, "fullscreen zoom");
  await editor.getByRole("button", { name: "退出全屏", exact: true }).click();
  // CSS shares the same component and needs both directions as well.
  await editor.getByRole("tab", { name: "CSS", exact: true }).click();
  const css = editor.getByRole("textbox", { name: "自定义 CSS" });
  await css.fill(
    Array.from({ length: 160 }, (_, i) => ".test" + i + "{--long:'" + "x".repeat(260) + "'}").join(
      "\n",
    ),
  );
  await check(css, "CSS normal");
  await css.fill("p{}");
  await page.waitForFunction(() => !document.querySelector("[data-code-scrollbar]"));
  console.log(
    "CODE SCROLLBARS PASS: overflow only, actual mouse drag on both axes, gutter/highlight exact sync, unchanged caret, fullscreen/theme/font/CSS.",
  );
} finally {
  await browser.close();
}
