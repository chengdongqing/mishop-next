import { chromium } from "playwright-core";
import assert from "node:assert/strict";
const base = process.env.MISHOP_AUTH_TEST_ORIGIN;
if (!base || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base))
  throw new Error("Only isolated loopback server allowed");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await ctx.route("**/*", (r) =>
    r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  const page = await ctx.newPage();
  const goto = async (path) => {
    const res = await page.goto(base + path, { waitUntil: "domcontentloaded", timeout: 60000 });
    assert.equal(res.status(), 200);
  };
  await goto("/auth/signin");
  await page.locator("input[name=identifier][type=email]").waitFor();
  assert.equal(await page.locator("input[name=password]").inputValue(), "");
  await page.getByRole("button", { name: /GitHub/ }).waitFor();
  assert(await page.getByRole("button", { name: /GitHub/ }).isDisabled());
  assert(await page.getByRole("button", { name: /Google/ }).isDisabled());
  assert.equal(await page.getByRole("button", { name: /QQ|微博/ }).count(), 0);
  assert.equal(await page.getByRole("button", { name: /支付宝/ }).count(), 1);
  assert(await page.getByRole("button", { name: /支付宝/ }).isDisabled());
  assert.equal(await page.getByRole("button", { name: /微信/ }).count(), 1);
  assert(await page.getByRole("button", { name: /微信/ }).isDisabled());
  await goto("/auth/signin/email");
  await page.locator("input[name=email][type=email]").waitFor();
  await goto("/auth/signup");
  await page.locator("input[name=email][type=email]").waitFor();
  assert.equal(await page.locator("input[name=phone]").count(), 0);
  assert.equal(await page.locator("input[name=analyticsOptIn]").isChecked(), false);
  assert.equal(await page.locator("input[name=analyticsOptIn]").getAttribute("required"), null);
  assert((await page.locator("input[name=agreed]").getAttribute("required")) !== null);
  const removed = await page.goto(base + "/auth/signin/legacy?callback=/admin", {
    waitUntil: "domcontentloaded",
    timeout: 60000,
  });
  assert.equal(removed.status(), 404);
  await goto("/auth/reset-password");
  await page.locator(".ant-select").waitFor();
  assert.equal(await page.locator("input[name=type]").inputValue(), "email");
  await page.locator("input[name=identifier][type=email]").waitFor();
  const fieldStyles = async () =>
    page.evaluate(() => {
      const input = document.querySelector("main input[name=identifier]");
      const selector = document.querySelector("main .ant-select-selector");
      if (!input || !selector || !input.parentElement) throw new Error("missing controls");
      const style = (element) => {
        const css = getComputedStyle(element);
        return {
          height: element.getBoundingClientRect().height,
          radius: css.borderRadius,
          background: css.backgroundColor,
          border: css.borderTopColor,
        };
      };
      return {
        input: style(input.parentElement),
        select: style(selector),
        font: getComputedStyle(input).fontSize,
        selectFont: getComputedStyle(selector.querySelector(".ant-select-selection-item")).fontSize,
      };
    });
  const light = await fieldStyles();
  assert.deepEqual(light.input, light.select);
  assert.equal(light.font, light.selectFont);
  const combobox = page.locator("main .ant-select");
  const phoneOption = page.locator(".ant-select-item-option").filter({ hasText: "手机号" });
  // Next dev may paint the server-rendered combobox before hydration. Retry
  // opening only while it remains closed, never click an already-open control.
  for (let attempt = 0; attempt < 5 && !(await phoneOption.isVisible()); attempt++) {
    if (!(await combobox.evaluate((el) => el.classList.contains("ant-select-open"))))
      await combobox.click();
    await phoneOption.waitFor({ state: "visible", timeout: 1500 }).catch(() => {});
  }
  await phoneOption.waitFor({ state: "visible" });
  assert(
    await page
      .locator("main .ant-select-selector")
      .evaluate((el) => getComputedStyle(el).outlineWidth !== "0px"),
  );
  await phoneOption.click();
  await page.locator("input[name=identifier][type=tel]").waitFor();
  assert.equal(await page.locator("input[name=type]").inputValue(), "phone");
  await ctx.addCookies([
    { name: "theme", value: "dark", url: base },
    { name: "locale", value: "ar", url: base },
  ]);
  await goto("/auth/reset-password");
  await page.locator("main .ant-select-selector").waitFor();
  const dark = await fieldStyles();
  assert.deepEqual(dark.input, dark.select);
  assert.equal(dark.font, dark.selectFont);
  assert.equal(await page.locator("html").getAttribute("dir"), "rtl");
  console.log(
    "auth browser pass (matching select/input dimensions and colors, dark RTL): email/password/OTP/signup, disabled GitHub/Google, no QQ/Weibo, retained Alipay/WeChat, removed legacy route, AntD email-default reset phone switch",
  );
} finally {
  await browser.close();
}
