import assert from "node:assert/strict";
import mysql from "mysql2/promise";
import { chromium } from "playwright-core";

const origin = process.env.MISHOP_TEST_ORIGIN;
const database = new URL(process.env.DATABASE_URL || "mysql://invalid/");
assert.equal(process.env.MISHOP_ORDER_NAV_FIXTURE, "1");
assert.match(origin ?? "", /^http:\/\/127\.0\.0\.1:\d+$/);
assert.equal(database.protocol, "mysql:");
assert.equal(database.hostname, "127.0.0.1");
assert(database.port && database.port !== "3306");
assert.equal(database.pathname, "/mishop_test");

const connection = await mysql.createConnection(database.toString());
let browser;
try {
  const [[owner]] = await connection.query("SELECT email FROM users WHERE id=1");
  assert.equal(owner.email, "owner@example.invalid");
  const [[existing]] = await connection.query("SELECT COUNT(*) AS count FROM orders");
  assert.equal(existing.count, 0, "Use a fresh isolated order fixture");
  for (let index = 1; index <= 19; index++) {
    const orderNumber = "NAV-ORDER-" + String(index).padStart(2, "0");
    const [order] = await connection.execute(
      "INSERT INTO orders(order_number,user_id,products_count,products_amount,shipping_fee,discount_amount,payable_amount,recipient_name,recipient_phone,recipient_address,status) VALUES(?,?,1,10,0,0,10,'Fixture recipient','10000000000','Fixture address',?)",
      [orderNumber, index === 19 ? 2 : 1, index === 18 ? "canceled" : "completed"],
    );
    await connection.execute(
      "INSERT INTO order_items(order_id,product_id,product_name,sku_id,sku_name,picture_url,price,quantity,subtotal) VALUES(?,1,'Fixture product',1,'Fixture SKU','/logo.png',10,1,10)",
      [order.insertId],
    );
  }

  browser = await chromium.launch({
    headless: true,
    executablePath:
      process.env.CHROME_EXECUTABLE ??
      "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
    args: ["--no-first-run", "--disable-background-networking"],
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 960 },
    locale: "en",
  });
  await context.addCookies([{ name: "locale", value: "en", url: origin }]);
  await context.route("**/*", (route) => {
    const url = route.request().url();
    return url.startsWith(origin + "/") || /^(data|blob):/.test(url)
      ? route.continue()
      : route.abort();
  });
  const { csrfToken } = await (await context.request.get(origin + "/api/auth/csrf")).json();
  await context.request.post(origin + "/api/auth/callback/password", {
    form: { csrfToken, identifier: owner.email, password: "FixturePwd12345", agreed: "1" },
    maxRedirects: 0,
  });
  assert.equal(
    (await (await context.request.get(origin + "/api/auth/session")).json()).user.id,
    "1",
  );

  const page = await context.newPage();
  const list = "/orders?page=2&status=completed&q1=NAV-ORDER";
  await page.goto(origin + list);
  const number = page.getByRole("link", { name: "NAV-ORDER-04", exact: true });
  await number.waitFor();
  assert.equal(await page.getByRole("link", { name: "NAV-ORDER-17", exact: true }).count(), 0);
  const detailPath = new URL(await number.getAttribute("href"), origin);
  const id = detailPath.pathname.split("/").at(-1);
  const card = page.locator("#order-" + id);
  const detail = card.getByRole("link", { name: "Order details", exact: true });
  assert.equal(await detail.getAttribute("href"), await number.getAttribute("href"));
  const nav = page.locator("[data-shop-user-nav]");
  await nav.evaluate((element) => {
    window.orderFixtureNav = element;
  });

  let release;
  let notify;
  const paused = new Promise((resolve) => {
    notify = resolve;
  });
  const gate = new Promise((resolve) => {
    release = resolve;
  });
  const delayed = async (route) => {
    if (route.request().headers()["next-router-prefetch"]) return route.fallback();
    notify();
    await gate;
    await route.fallback();
  };
  const routePattern = "**" + detailPath.pathname + "?*";
  await page.route(routePattern, delayed);
  try {
    await number.click();
    let timeout;
    try {
      await Promise.race([
        paused,
        new Promise((_, reject) => {
          timeout = setTimeout(
            () => reject(Error("Detail network request was not observed")),
            8000,
          );
        }),
      ]);
    } finally {
      clearTimeout(timeout);
    }
    assert(await nav.evaluate((element) => window.orderFixtureNav === element));
  } finally {
    release();
    await page.unroute(routePattern, delayed);
  }
  const back = page.getByRole("link", { name: "Back to orders", exact: true });
  const selected = nav.getByRole("link", { name: "My orders", exact: true });
  for (const open of [false, true]) {
    if (open) await detail.click();
    await back.waitFor();
    assert.equal(await selected.getAttribute("aria-current"), "page");
    assert(await nav.evaluate((element) => window.orderFixtureNav === element));
    assert.equal(await back.getAttribute("href"), list + "#order-" + id);
    await back.click();
    await page.waitForURL((url) => url.pathname + url.search + url.hash === list + "#order-" + id);
    await number.waitFor();
    await page.waitForFunction((id) => {
      const rect = document.getElementById("order-" + id)?.getBoundingClientRect();
      return rect && rect.top >= 0 && rect.top < innerHeight;
    }, id);
    assert(await nav.evaluate((element) => window.orderFixtureNav === element));
  }

  // The account routes share the same client navigation instance, not simply identical markup.
  for (const path of [
    "/orders/reviews",
    "/user",
    "/user/favorites",
    "/user/addresses",
    "/orders",
  ]) {
    const item = nav.locator(`a[href="${path}"]`);
    await item.click();
    await page.waitForURL((url) => url.pathname === path);
    await item.waitFor();
    assert(
      await nav.evaluate((element) => window.orderFixtureNav === element),
      path + " remounted the sidebar",
    );
    assert.equal(await item.getAttribute("aria-current"), "page");
  }

  for (const suffix of [
    "",
    "?page=2&returnTo=https%3A%2F%2Foutside.invalid",
    "?page=2&status=wrong",
  ]) {
    await page.goto(origin + detailPath.pathname + suffix);
    assert.equal(await back.getAttribute("href"), "/orders");
  }
  const [[foreign]] = await connection.query("SELECT id FROM orders WHERE user_id=2");
  const denied = await context.request.get(origin + "/orders/" + foreign.id);
  assert(!(await denied.text()).includes("NAV-ORDER-19"), "Other buyers' order data stays private");
  console.log(
    "Orders: persistent navigation, both detail links, filtered return with anchor, and safe fallback passed",
  );
} finally {
  await browser?.close();
  await connection.end();
}
