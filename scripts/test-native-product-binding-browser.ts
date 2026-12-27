/** Real host product configuration and public preview on disposable authenticated fixture. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN,
  token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN,
  browserPackage = process.env.MISHOP_TEST_BROWSER_PACKAGE;
if (!origin || !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) || !token || !browserPackage)
  throw Error("Requires isolated product fixture");
const { chromium } = createRequire(browserPackage)("playwright-core");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const admin = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  colorScheme: "light",
});
await admin.addCookies([
  { name: "locale", value: "zh-CN", url: origin },
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
const publicContext = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  colorScheme: "light",
});
await publicContext.addCookies([{ name: "locale", value: "zh-CN", url: origin }]);
const errors: string[] = [];
for (const context of [admin, publicContext])
  await context.route(
    "**/*",
    (route: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) =>
      route
        .request()
        .url()
        .startsWith(origin + "/") || /^(data|blob):/.test(route.request().url())
        ? route.continue()
        : route.abort(),
  );
try {
  const page = await admin.newPage();
  page.setDefaultNavigationTimeout(90000);
  page.on("pageerror", (error: Error) => errors.push(error.message));
  await page.goto(origin + "/admin/customization/customized-products/100");
  await page.getByRole("textbox", { name: "名称", exact: true }).waitFor();
  const picker = page.getByRole("dialog", { name: "选择设计", exact: true });
  for (const id of [7, 8]) {
    await page.getByRole("button", { name: "关联设计", exact: true }).click();
    await picker.getByRole("button", { name: "合成姓名设计 " + id, exact: true }).click();
    await picker.waitFor({ state: "hidden" });
  }
  const first = page.getByRole("button", { name: "合成姓名设计 7 拖动排序", exact: true });
  const second = page.getByRole("button", { name: "合成姓名设计 8 拖动排序", exact: true });
  await second.press("Space");
  await second.press("ArrowUp");
  await second.press("Space");
  await page
    .getByRole("button")
    .filter({ hasText: /^保\s*存$/ })
    .click();
  await page.getByText("草稿已保存", { exact: true }).waitFor();
  await page.reload();
  await first.waitFor();
  await second.waitFor();
  const [firstBox, secondBox] = await Promise.all([first.boundingBox(), second.boundingBox()]);
  assert(firstBox && secondBox && secondBox.y < firstBox.y, "Design order persisted after reload");
  await page.getByRole("button", { name: "保存 更多操作", exact: true }).click();
  await page
    .getByRole("button")
    .filter({ hasText: /^保存&更新$/ })
    .click();
  const confirm = page.getByRole("dialog", { name: "公开此商品的定制预览？" });
  await confirm.getByRole("button", { name: /^确\s*定$/ }).click();
  await page.getByText("顾客定制预览已发布", { exact: true }).first().waitFor();
  const publicPage = await publicContext.newPage();
  publicPage.setDefaultNavigationTimeout(90000);
  publicPage.on("pageerror", (error: Error) => errors.push(error.message));
  await publicPage.goto(origin + "/products/100/buy");
  assert.equal(await publicPage.getByRole("link", { name: "开始定制", exact: true }).count(), 0);
  assert.match(publicPage.url(), /\/products\/100\/buy/);
  const nativeFields = publicPage.getByPlaceholder("您的名字", { exact: true });
  const fallbackFields = publicPage.getByLabel("您的名字", { exact: true });
  await nativeFields.or(fallbackFields).first().waitFor();
  const fields = (await nativeFields.count()) ? nativeFields : fallbackFields;
  await fields.first().fill("Native MiShop");
  await publicPage.locator("svg").getByText("Native MiShop", { exact: true }).waitFor();
  const checkout = publicPage.getByRole("button", { name: "加入购物车", exact: true });
  assert.equal(await checkout.count(), 1);
  assert.equal(await checkout.isDisabled(), true);
  await publicPage.goto(origin + "/products/101/buy");
  await publicPage.getByRole("button", { name: "加入购物车", exact: true }).waitFor();
  assert.equal(await publicPage.getByRole("link", { name: "开始定制", exact: true }).count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS one host product→two ordered designs, MySQL reload, publish native preview, actual inline storefront preview, ordinary product unchanged",
  );
} finally {
  await browser.close();
}
