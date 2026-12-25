import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import mysql from "mysql2/promise";
import { checkAdminOrderSmoke } from "../tests/fixtures/admin-order-smoke.mjs";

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
const url = new URL(database);
if (
  url.protocol !== "mysql:" ||
  url.hostname !== "127.0.0.1" ||
  url.pathname !== "/mishop_test" ||
  !url.port ||
  url.port === "3306"
)
  throw new Error("Only the fresh loopback disposable database is allowed.");
const db = await mysql.createConnection(database);
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const context = await browser.newContext({
    viewport: { width: 1400, height: 980 },
    colorScheme: "light",
  });
  await context.addCookies([
    { name: "authjs.session-token", value: token, url: base, httpOnly: true, sameSite: "Lax" },
    { name: "locale", value: "zh-CN", url: base },
  ]);
  await context.route("**/*", (route) =>
    route.request().url().startsWith(base) || /^(data|blob):/.test(route.request().url())
      ? route.continue()
      : route.abort(),
  );
  const page = await context.newPage();
  await checkAdminOrderSmoke(page, base);
  // Exercise the actual server-backed permissions on the synthetic administrator only.
  await db.execute(
    "UPDATE admin_readers SET can_fulfill_orders=0,can_ship_orders=0,can_review_returns=0,can_receive_returns=0 WHERE user_id=1",
  );
  await page.goto(base + "/admin/orders/7001");
  await page.getByText("138****0001", { exact: true }).waitFor();
  assert.equal(await page.getByText("Synthetic recipient", { exact: true }).count(), 0);
  assert.equal(await page.getByText("Fixture Street 8, Suite 12", { exact: true }).count(), 0);
  assert.equal(await page.getByText("13800000001", { exact: true }).count(), 0);
  assert.equal(await page.getByRole("button", { name: "确认发货" }).count(), 0);
  assert.equal(await page.getByRole("button", { name: /发起售后/ }).count(), 0);
  const [orders] = await db.query("SELECT status, express_number FROM orders WHERE id=7001");
  const [requests] = await db.query("SELECT COUNT(*) AS total FROM after_sale_requests");
  assert.equal(orders[0].status, "pending_shipping");
  assert.equal(orders[0].express_number, null);
  assert.equal(Number(requests[0].total), 2);
  console.log(
    "Actual authenticated order page: authorized snapshot, read-only masking, guarded dialogs, no mutations submitted PASS.",
  );
} finally {
  await browser.close();
  await db.end();
}
