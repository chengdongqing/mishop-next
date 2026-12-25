/** Real monolith rich native buyer UI, restricted to an approved isolated host fixture. */
import assert from "node:assert/strict";
import { createRequire } from "node:module";
const origin = process.env.MISHOP_NATIVE_TEST_ORIGIN,
  token = process.env.MISHOP_NATIVE_TEST_SESSION_TOKEN,
  browserPackage = process.env.MISHOP_TEST_BROWSER_PACKAGE;
if (
  process.env.MISHOP_NATIVE_TEST !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !token ||
  !browserPackage
)
  throw Error("Requires guarded synthetic host preview test");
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
  }),
  pub = await browser.newContext({ viewport: { width: 1440, height: 1000 }, colorScheme: "light" });
await admin.addCookies([
  { name: "authjs.session-token", value: token, url: origin, httpOnly: true, sameSite: "Lax" },
]);
const errors: string[] = [],
  external: string[] = [],
  assets: string[] = [];
for (const context of [admin, pub])
  await context.route(
    "**/*",
    (r: { request(): { url(): string }; continue(): Promise<void>; abort(): Promise<void> }) => {
      const url = r.request().url();
      if (url.startsWith(origin + "/") || /^(data|blob):/.test(url)) return r.continue();
      external.push(url);
      return r.abort();
    },
  );
try {
  const page = await admin.newPage();
  page.setDefaultNavigationTimeout(90000);
  page.on("pageerror", (e: Error) => errors.push(e.message));
  await page.goto(origin + "/admin/customization/customized-products/100");
  await page
    .getByRole("heading", { name: "合成定制商品（非销售）", exact: true })
    .waitFor({ timeout: 45000 });
  while (await page.locator(".ant-select-selection-item-remove").count())
    await page.locator(".ant-select-selection-item-remove").first().click();
  const select = page
    .locator(".ant-select")
    .filter({ has: page.getByRole("combobox", { name: "选择设计（最多 50 个）" }) });
  await select.click();
  await page
    .locator(".ant-select-dropdown")
    .getByText("合成原生多模板设计 #910003", { exact: true })
    .first()
    .click();
  await page.keyboard.press("Escape");
  const save = page.getByRole("button", { name: "保存定制草稿", exact: true });
  if (await save.isEnabled()) {
    await save.click();
    await page.getByText("草稿已保存", { exact: true }).waitFor();
  } else {
    // Same design already saved by a previous isolated composition test.
    await page.getByPlaceholder("Dog name", { exact: true }).waitFor();
  }
  await page.getByRole("button", { name: "发布定制预览", exact: true }).click();
  await page.getByText("公开此商品的定制预览？", { exact: true }).waitFor();
  await page.getByRole("button", { name: /确\s*定/ }).click();
  await page.getByText("顾客定制预览已发布", { exact: true }).first().waitFor({ timeout: 45000 });
  const buyer = await pub.newPage();
  buyer.setDefaultNavigationTimeout(90000);
  buyer.on("pageerror", (e: Error) => errors.push(e.message));
  buyer.on("response", (r: { url(): string; ok(): boolean }) => {
    if (
      r.ok() &&
      r.url().includes("/api/customization/public-preview/100/") &&
      r.url().includes("/assets/")
    )
      assets.push(r.url());
  });
  await buyer.goto(origin + "/products/100/customize?sku=1000");
  const dog = buyer.getByPlaceholder("Dog name", { exact: true }),
    cat = buyer.getByPlaceholder("Cat name", { exact: true });
  await dog.waitFor({ timeout: 45000 });
  await dog.fill("Native Luna");
  await buyer
    .locator("svg.podSvg")
    .first()
    .locator('[data-layer="4-Dog name"]')
    .getByText("Native Luna", { exact: true })
    .waitFor();
  await buyer.getByRole("button", { name: "Square dog", exact: true }).click();
  await buyer.getByText("Cat", { exact: true }).click();
  await dog.waitFor({ state: "hidden" });
  await cat.waitFor({ state: "visible" });
  await cat.fill("Native Milo");
  await buyer
    .locator("svg.podSvg")
    .first()
    .locator('[data-layer="5-Cat name"]')
    .getByText("Native Milo", { exact: true })
    .waitFor();
  assert.equal(await buyer.locator('svg.podSvg [data-layer="3-Pet clipart"]').count(), 0);
  const received = buyer.waitForResponse(
    (r: { request(): { headers(): Record<string, string>; method(): string } }) =>
      r.request().method() === "POST" && Boolean(r.request().headers()["next-action"]),
  );
  await buyer.getByRole("button", { name: "验证当前定制", exact: true }).click();
  const response = await received;
  assert.equal(response.status(), 200);
  await buyer.getByText("上一次定制验证通过；修改后请重新验证。", { exact: true }).waitFor();
  // Image decoding may complete after successful validation; wait for the
  // actual approved scoped asset response instead of racing the response observer.
  if (!assets.length)
    await buyer.waitForResponse(
      (r: { url(): string; ok(): boolean }) =>
        r.ok() &&
        r.url().includes("/api/customization/public-preview/100/") &&
        r.url().includes("/assets/"),
    );
  assert.ok(assets.length > 0, "native renderer consumed approved scoped media");
  const allowed = await buyer.request.get(assets[0]);
  assert.equal(allowed.status(), 200);
  assert.equal(allowed.headers()["content-type"], "image/png");
  const bad = assets[0].replace(/[a-f0-9]{64}$/, "f".repeat(64));
  assert.equal((await buyer.request.get(bad)).status(), 404);
  assert.notEqual(
    (await buyer.request.get(origin + "/api/customization/media/runtime-demo-dog")).status(),
    200,
    "private asset route must remain private",
  );
  assert.equal(
    await buyer.getByRole("button", { name: /加入购物车|立即购买|立即下单|支付/ }).count(),
    0,
  );
  assert.deepEqual(errors, []);
  // The existing MiShop storefront footer decorates itself with this unrelated
  // external slogan. The router still aborts it; only native preview assets
  // must be fully same-origin.
  assert.deepEqual(
    external.filter(
      (url) => url !== "https://cdn.cnbj1.fds.api.mi-img.com/staticsfile/global/slogan2020.png",
    ),
    [],
  );
  console.log(
    "PASS actual monolith published native multi-template, conditional name/clipart, same-origin validation, scoped asset and no checkout",
  );
} finally {
  await browser.close();
}
