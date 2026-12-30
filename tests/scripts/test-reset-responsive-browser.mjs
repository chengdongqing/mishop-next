import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = process.env.MISHOP_AUTH_TEST_ORIGIN;
if (!base || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error("Isolated only");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const results = [];
  for (const width of [375, 390, 768, 1280]) {
    const ctx = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile: width < 768,
      hasTouch: width < 768,
      deviceScaleFactor: width < 768 ? 2 : 1,
    });
    await ctx.route("**/*", (r) =>
      r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url())
        ? r.continue()
        : r.abort(),
    );
    const page = await ctx.newPage();
    for (const locale of ["zh-CN", "ar"]) {
      await ctx.addCookies([
        { name: "locale", value: locale, url: base },
        { name: "theme", value: locale === "ar" ? "dark" : "light", url: base },
      ]);
      const response = await page.goto(base + "/auth/reset-password", {
        waitUntil: "domcontentloaded",
        timeout: 60000,
      });
      assert.equal(response.status(), 200);
      await page.locator("input[name=identifier]").waitFor();
      const info = await page.evaluate(() => {
        const main = document.querySelector("#reset-main"),
          form = main.querySelector("form"),
          link = main.querySelector('a[href$="/auth/signin"]');
        const r = (e) => e.getBoundingClientRect();
        const style = getComputedStyle(link);
        const controls = [
          ...main.querySelectorAll(
            "input:not([type=hidden]):not([aria-hidden=true]),button,.ant-select",
          ),
        ];
        return {
          viewport: innerWidth,
          scroll: document.documentElement.scrollWidth,
          dir: document.documentElement.dir,
          card: r(form.parentElement).width,
          formBottom: r(form).bottom,
          linkTop: r(link).top,
          linkCount: document.querySelectorAll('a[href$="/auth/signin"]').length,
          cursor: style.cursor,
          overflow: controls.filter((el) => {
            const b = r(el);
            return b.width > 0 && (b.left < -0.5 || b.right > innerWidth + 0.5);
          }).length,
        };
      });
      assert.equal(info.viewport, width);
      assert(info.scroll <= width + 1 && info.overflow === 0, JSON.stringify(info));
      assert.equal(info.dir, locale === "ar" ? "rtl" : "ltr");
      assert(
        info.linkTop >= info.formBottom && info.linkCount === 1 && info.cursor === "pointer",
        JSON.stringify(info),
      );
      assert.equal(await page.locator("input[name=type]").inputValue(), "email");
      results.push({ width, locale, ...info });
    }
    await ctx.close();
  }
  console.log(JSON.stringify({ pass: results.length, results }));
} finally {
  await browser.close();
}
