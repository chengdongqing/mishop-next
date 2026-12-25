/** Actual buyer UI add-to-cart, guarded development only. */
import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN,
  token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN;
if (
  process.env.MISHOP_NATIVE_CHECKOUT_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !token
)
  throw Error("Requires isolated native checkout fixture");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(origin + "/") || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  await context.addCookies([
    { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
  ]);
  const page = await context.newPage();
  page.setDefaultNavigationTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(origin + "/products/100/customize?sku=1000");
  await page.getByPlaceholder("Dog name", { exact: true }).waitFor({ timeout: 60000 });
  await page.getByPlaceholder("Dog name", { exact: true }).fill("Test Luna");
  await page.getByRole("button", { name: "Square dog", exact: true }).click();
  await page.getByRole("button", { name: "测试加入购物车", exact: true }).click();
  await page.waitForURL(/\/cart(?:\?|$)/, { timeout: 60000 });
  assert.deepEqual(errors, []);
  console.log("Actual native buyer selection → server action → cart PASS");
} finally {
  await browser.close();
}
