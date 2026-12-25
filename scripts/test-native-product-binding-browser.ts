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
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
const publicContext = await browser.newContext({
  viewport: { width: 1440, height: 1000 },
  colorScheme: "light",
});
const errors: string[] = [];
for (const context of [admin, publicContext])
  await context.route(
    "**/*",
    (route: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) =>
      route.request().url().startsWith(origin) || /^(data|blob):/.test(route.request().url())
        ? route.continue()
        : route.abort(),
  );
try {
  const page = await admin.newPage();
  page.setDefaultNavigationTimeout(90000);
  page.on("pageerror", (error: Error) => errors.push(error.message));
  await page.goto(origin + "/admin/customization/customized-products/100");
  await page
    .getByRole("heading", { name: "合成定制商品（非销售）", exact: true })
    .waitFor({ timeout: 45000 });
  const select = page
    .locator(".ant-select")
    .filter({ has: page.getByRole("combobox", { name: "选择设计（最多 50 个）" }) });
  await select.click();
  await page
    .locator(".ant-select-dropdown")
    .getByText("合成姓名设计 7 #7", { exact: true })
    .first()
    .click();
  if (!(await page.locator(".ant-select-dropdown").isVisible())) await select.click();
  await page
    .locator(".ant-select-dropdown")
    .getByText("合成姓名设计 8 #8", { exact: true })
    .first()
    .click();
  await page.keyboard.press("Escape");
  await page.getByRole("button", { name: "上移设计 8" }).click();
  await page.getByRole("button", { name: "保存定制草稿", exact: true }).click();
  await page.getByText("草稿已保存", { exact: true }).waitFor();
  await page.reload();
  await page.getByText("1. 合成姓名设计 8", { exact: true }).waitFor();
  await page.getByText("2. 合成姓名设计 7", { exact: true }).waitFor();
  await page.getByRole("button", { name: "发布定制预览", exact: true }).click();
  await page.getByText("公开此商品的定制预览？", { exact: true }).waitFor();
  await page.getByRole("button", { name: /确\s*定/ }).click();
  await page.getByText("顾客定制预览已发布", { exact: true }).first().waitFor();
  const publicPage = await publicContext.newPage();
  publicPage.setDefaultNavigationTimeout(90000);
  publicPage.on("pageerror", (error: Error) => errors.push(error.message));
  await publicPage.goto(origin + "/products/100/buy");
  const entry = publicPage.getByRole("link", { name: "开始定制", exact: true });
  await entry.waitFor({ timeout: 45000 });
  assert.equal(
    await publicPage.getByRole("button", { name: "加入购物车", exact: true }).count(),
    0,
  );
  await entry.click();
  await publicPage.waitForURL("**/products/100/customize?sku=1000");
  await publicPage.getByRole("heading", { name: "个性化定制预览", exact: true }).waitFor();
  const nativeFields = publicPage.getByPlaceholder("您的名字", { exact: true });
  const fallbackFields = publicPage.getByLabel("您的名字", { exact: true });
  await nativeFields.or(fallbackFields).first().waitFor();
  const fields = (await nativeFields.count()) ? nativeFields : fallbackFields;
  await fields.first().fill("Native MiShop");
  await publicPage.locator("svg").getByText("Native MiShop", { exact: true }).waitFor();
  assert.equal(await publicPage.getByRole("button", { name: /加入购物车|立即购买/ }).count(), 0);
  await publicPage.goto(origin + "/products/101/buy");
  await publicPage.getByRole("button", { name: "加入购物车", exact: true }).waitFor();
  assert.equal(await publicPage.getByRole("link", { name: "开始定制", exact: true }).count(), 0);
  assert.deepEqual(errors, []);
  console.log(
    "PASS one host product→two ordered designs, MySQL reload, publish native preview, actual storefront CTA/preview, ordinary product unchanged",
  );
} finally {
  await browser.close();
}
