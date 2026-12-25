import assert from "node:assert/strict";
import { chromium } from "playwright-core";

const base = process.env.MISHOP_ORDER_TEST_ORIGIN;
const token = process.env.MISHOP_ORDER_TEST_SESSION_TOKEN;
const database = process.env.EMPTY_CHECKOUT_DATABASE_URL;
if (
  process.env.MISHOP_ADMIN_ORDER_TEST !== "1" ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(base || "") ||
  !token ||
  !database
)
  throw new Error("Only an isolated synthetic test server is allowed.");
const db = new URL(database);
if (
  db.protocol !== "mysql:" ||
  db.hostname !== "127.0.0.1" ||
  db.pathname !== "/mishop_test" ||
  !db.port ||
  db.port === "3306"
)
  throw new Error("Only the fresh loopback disposable database is allowed.");
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1400, height: 980 },
    colorScheme: "dark",
  });
  await context.addCookies([
    { name: "authjs.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" },
    { name: "locale", value: "ar", url: base },
    { name: "theme", value: "dark", url: base },
  ]);
  await context.route("**/*", (route) =>
    route.request().url().startsWith(base) || /^(data|blob):/.test(route.request().url())
      ? route.continue()
      : route.abort(),
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  assert.equal((await page.goto(base + "/admin/products?category=79001")).status(), 200);
  const selected = page.locator(".ant-cascader .ant-select-selection-item");
  await selected.waitFor();
  assert.equal(await page.locator('input[name="category"]').inputValue(), "79001");
  assert.equal(await selected.innerText(), "SMOKE Parent");
  assert.equal(await page.locator(".ant-cascader.ant-select-rtl").count(), 1);
  for (const name of ["parent", "child", "leaf"])
    await page.getByText("Category fixture " + name + " product", { exact: true }).waitFor();
  assert.equal(
    await page.getByText("Category fixture unrelated product", { exact: true }).count(),
    0,
  );
  const selector = page.locator(".ant-cascader .ant-select-selector");
  await selector.click();
  await page.locator(".ant-cascader-menu-item").filter({ hasText: "SMOKE Parent" }).click();
  await page.locator(".ant-cascader-menu-item").filter({ hasText: "SMOKE Child" }).click();
  assert.equal(await page.locator('input[name="category"]').inputValue(), "79002");
  assert.equal(new URL(page.url()).searchParams.get("category"), "79001");
  await page.locator(".ant-cascader-menu-item").filter({ hasText: "SMOKE Leaf" }).click();
  await page.waitForURL("**/admin/products?category=79003");
  await page.getByText("Category fixture leaf product", { exact: true }).waitFor();
  assert.equal(await page.getByText("Category fixture parent product", { exact: true }).count(), 0);
  assert.equal(await page.getByText("Category fixture child product", { exact: true }).count(), 0);
  assert.equal(
    await page.locator(".ant-cascader .ant-select-selection-item").innerText(),
    "SMOKE Parent / SMOKE Child / SMOKE Leaf",
  );
  assert.deepEqual(errors, []);
  console.log(
    "Actual category browser: root includes all 3 levels; RTL cascader leaf selection and validated URL/hidden ID PASS.",
  );
} finally {
  await browser.close();
}
