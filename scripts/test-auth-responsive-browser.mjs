import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = process.env.MISHOP_AUTH_TEST_ORIGIN;
if (!base || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base)) throw Error("Only isolated loopback");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const results = [];
  for (const width of [375, 390, 768, 1280]) {
    const context = await browser.newContext({
      viewport: { width, height: 900 },
      isMobile: width < 768,
      hasTouch: width < 768,
      deviceScaleFactor: width < 768 ? 2 : 1,
    });
    await context.route("**/*", (r) =>
      r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url())
        ? r.continue()
        : r.abort(),
    );
    const page = await context.newPage();
    for (const locale of ["zh-CN", "ar"]) {
      await context.addCookies([
        { name: "locale", value: locale, url: base },
        { name: "theme", value: locale === "ar" ? "dark" : "light", url: base },
      ]);
      for (const path of ["/auth/signin", "/auth/signup", "/auth/signin/email"]) {
        const res = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 60000 });
        assert.equal(res.status(), 200);
        await page
          .locator("main form input[name=identifier], main form input[name=email]")
          .first()
          .waitFor();
        const info = await page.evaluate(() => {
          const bounds = (s) => {
            const e = document.querySelector(s),
              r = e?.getBoundingClientRect();
            return r
              ? {
                  left: r.left,
                  right: r.right,
                  top: r.top,
                  bottom: r.bottom,
                  width: r.width,
                  display: getComputedStyle(e).display,
                }
              : null;
          };
          const overflow = [
            ...document.querySelectorAll(
              "[data-auth-layout] main input:not([type=hidden]),[data-auth-layout] main button,[data-auth-layout] header button,[data-auth-layout] footer",
            ),
          ].filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && (r.left < -0.5 || r.right > innerWidth + 0.5);
          }).length;
          return {
            width: innerWidth,
            scroll: document.documentElement.scrollWidth,
            body: document.body.scrollWidth,
            dir: document.documentElement.dir,
            main: bounds("#auth-main"),
            side: bounds("[data-auth-layout] aside"),
            layout: bounds("[data-auth-layout]"),
            overflow,
            header: (() => {
              const rect = (s) => document.querySelector(s).getBoundingClientRect().toJSON();
              return {
                brand: rect(".auth-header-brand"),
                settings: rect(".auth-header-settings"),
                links: rect(".auth-header-links"),
                list: rect(".auth-header-link-list"),
                hrefs: [...document.querySelectorAll(".auth-header-links a")].map((a) =>
                  a.getAttribute("href"),
                ),
              };
            })(),
          };
        });
        assert.equal(info.width, width, JSON.stringify(info));
        assert(
          info.scroll <= width + 1 && info.body <= width + 1 && info.overflow === 0,
          JSON.stringify(info),
        );
        assert(info.main.left >= 0 && info.main.right <= width + 1);
        assert.equal(info.dir, locale === "ar" ? "rtl" : "ltr");
        assert.deepEqual(
          info.header.hrefs,
          ["terms", "privacy", "help"].map((page) => `/${locale}/legal/${page}`),
        );
        if (width < 640) {
          const { brand, settings, links, list } = info.header;
          const center = (r) => r.x + r.width / 2;
          assert(
            Math.abs(brand.y + brand.height / 2 - (settings.y + settings.height / 2)) < 2,
            "brand/settings not on same row",
          );
          assert(
            links.y >= Math.max(brand.bottom, settings.bottom),
            "navigation must occupy dedicated second row",
          );
          assert(Math.abs(center(list) - width / 2) < 2, "legal link group must be centered");
          assert(
            locale === "ar" ? brand.left >= settings.right : brand.right <= settings.left,
            "RTL/LTR settings misaligned",
          );
        }
        assert.equal(info.side.display, width === 1280 ? "block" : "none");
        if (width === 1280) {
          const sideEdge = locale === "ar" ? info.side.right : info.side.left;
          const layoutEdge = locale === "ar" ? info.layout.right : info.layout.left;
          assert(Math.abs(sideEdge - layoutEdge) < 1, "classic banner must touch the inline edge");
          assert(Math.abs(info.side.top - info.layout.top) < 1, "classic banner must touch top");
          assert(
            Math.abs(info.side.bottom - info.layout.bottom) < 1,
            "classic banner must touch bottom",
          );
        }
        if (path === "/auth/signup") {
          assert(await page.locator("input[name=agreed]").evaluate((e) => e.required));
          assert.equal(
            await page
              .locator("input[name=analyticsOptIn]")
              .evaluate((e) => e.required || e.checked),
            false,
          );
        }
        results.push({
          width,
          locale,
          path,
          card: Math.round(info.main.width),
          scroll: info.scroll,
        });
      }
    }
    if (width === 1280) {
      await page.goto(base + "/zh-CN/auth/signin?ui=glass", { waitUntil: "domcontentloaded" });
      await page.locator("html[data-mishop-visual-preview=glass]").waitFor();
      const margins = await page.locator("[data-auth-layout] aside").evaluate((element) => {
        const style = getComputedStyle(element);
        return [
          style.marginBlockStart,
          style.marginBlockEnd,
          style.marginInlineStart,
          getComputedStyle(element.querySelector("img")).borderRadius,
        ];
      });
      assert.deepEqual(
        margins,
        ["16px", "16px", "16px", "24px"],
        "glass banner keeps its inset and corner radius",
      );
    }
    if (width === 375) {
      const r = await page.goto(base + "/auth/signin/legacy", { waitUntil: "domcontentloaded" });
      assert.equal(r.status(), 404);
    }
    await context.close();
  }
  console.log(JSON.stringify({ pass: results.length, results }));
} finally {
  await browser.close();
}
