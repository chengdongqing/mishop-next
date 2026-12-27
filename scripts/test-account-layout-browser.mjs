import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const base = process.env.MISHOP_ACCOUNT_TEST_ORIGIN;
const database = new URL(process.env.DATABASE_URL || "mysql://invalid/");
if (
  !base ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(base) ||
  database.hostname !== "127.0.0.1" ||
  database.port === "3306" ||
  database.pathname !== "/mishop_test" ||
  !process.env.MISHOP_ACCOUNT_TEST_COOKIE
)
  throw Error("Isolated fixture required");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.route("**/*", (r) =>
    r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: process.env.MISHOP_ACCOUNT_TEST_COOKIE,
      url: base,
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  const page = await context.newPage();
  for (const locale of ["zh-CN", "ar"]) {
    await context.addCookies([
      { name: "locale", value: locale, url: base },
      { name: "theme", value: locale === "ar" ? "dark" : "light", url: base },
    ]);
    const res = await page.goto(base + "/account", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    assert.equal(res.status(), 200);
    await page.locator("#account-main").waitFor();
    const info = await page.evaluate(() => {
      const main = document.querySelector("#account-main"),
        row = main.parentElement,
        side = row.querySelector("aside"),
        footer = document.querySelector("footer");
      const r = (e) => e.getBoundingClientRect();
      const css = getComputedStyle(row);
      const expected =
        r(row).width -
        parseFloat(css.paddingLeft) -
        parseFloat(css.paddingRight) -
        r(side).width -
        parseFloat(css.columnGap);
      return {
        expected,
        actual: r(main).width,
        sidebar: r(side).width,
        footerOutside: !row.contains(footer),
        footerTop: r(footer).top,
        rowBottom: r(row).bottom,
        dir: document.documentElement.dir,
        settings: [...main.querySelectorAll(":scope > ul:first-of-type > li > button")].map(
          (e) => r(e).width,
        ),
      };
    });
    assert.equal(info.sidebar, 260);
    assert(Math.abs(info.actual - info.expected) < 1, JSON.stringify(info));
    assert(info.actual > 900, JSON.stringify(info));
    assert(info.footerOutside && info.footerTop >= info.rowBottom, JSON.stringify(info));
    assert.equal(info.dir, locale === "ar" ? "rtl" : "ltr");
    assert(info.settings.length >= 3 && info.settings.every((w) => w > 800), JSON.stringify(info));
    const icons = page.locator("#account-main section li span[role=img]");
    assert.equal(await icons.count(), 1);
    assert(await icons.first().getAttribute("title"));
    assert(await icons.first().getAttribute("aria-label"));
    assert.equal(await page.locator("#account-main section li .sr-only").count(), 3);
    console.log(locale, JSON.stringify(info));
  }
} finally {
  await browser.close();
}
