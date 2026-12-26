import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import mysql from "mysql2/promise";
const base = process.env.MISHOP_TEST_ORIGIN;
const id = Number(process.env.MISHOP_EVENT_TEST_PRODUCT_ID);
const dburl = new URL(process.env.DATABASE_URL || "");
assert.equal(process.env.MISHOP_INTEGRATED_FIXTURE, "1");
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base || ""));
assert.equal(dburl.hostname, "127.0.0.1");
assert.equal(dburl.pathname, "/mishop_test");
assert.notEqual(dburl.port, "3306");
assert(Number.isSafeInteger(id) && id > 0);
const db = await mysql.createConnection(dburl.toString());
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const title = "INTEGRATED_FLASH_FIXTURE_EVENT";
let session;
try {
  const [rows] = await db.query(
    "SELECT p.name,s.id,s.stocks FROM products p JOIN product_skus s ON s.product_id=p.id WHERE p.id=?",
    [id],
  );
  assert.equal(rows[0]?.name, "SSG_FIXTURE_TEMPLATE");
  assert.equal(rows[0].stocks, 5);
  const ctx = await browser.newContext({ locale: "en-US", viewport: { width: 1440, height: 900 } });
  await ctx.route("**/*", (r) =>
    r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  const page = await ctx.newPage();
  await page.goto(base + "/en");
  // Wait for the actual live commerce request to complete, not just initial shell.
  await page.getByRole("banner").waitFor();
  const [[before]] = await db.query("SELECT COUNT(*) n FROM flash_sale_sessions");
  assert.equal(Number(before.n), 0);
  assert.equal(await page.locator("[data-flash-sale]").count(), 0);
  const [event] = await db.query(
    "INSERT INTO flash_sale_sessions(title,starts_at,ends_at,enabled) VALUES(?,UTC_TIMESTAMP(3)-INTERVAL 1 MINUTE,UTC_TIMESTAMP(3)+INTERVAL 5 MINUTE,1)",
    [title],
  );
  session = event.insertId;
  const [item] = await db.query(
    "INSERT INTO flash_sale_items(session_id,sku_id,price,capacity,per_user_limit) VALUES(?,?,49,3,1)",
    [session, rows[0].id],
  );
  const html = await (await fetch(base + "/en")).text();
  assert(!html.includes(title), "Live event must not be baked into shared homepage HTML");
  await page.goto(base + "/en");
  await page
    .locator("[data-flash-sale]")
    .getByText(title, { exact: true })
    .first()
    .waitFor({ timeout: 20000 });
  const homeCard = page
    .locator("[data-flash-sale] a[href*='?sku=']")
    .filter({ hasText: rows[0].name });
  await homeCard.waitFor();
  const href = await homeCard.getAttribute("href");
  assert(href?.startsWith("/en/products/" + id + "/buy?"));
  const hinted = new URL(href, base);
  assert.equal(hinted.searchParams.get("sku"), String(rows[0].id));
  assert(!hinted.searchParams.has("flash"));
  await homeCard.click();
  await page.waitForURL(
    (url) =>
      url.pathname.endsWith("/products/" + id + "/buy") &&
      url.searchParams.get("sku") === String(rows[0].id) &&
      !url.searchParams.has("flash"),
  );
  const guestLink = page.getByRole("link", { name: "Sign in to buy", exact: true });
  await guestLink.waitFor();
  assert(
    (await guestLink.getAttribute("href")).includes(
      encodeURIComponent(hinted.pathname + hinted.search),
    ),
  );
  const { csrfToken } = await (await ctx.request.get(base + "/api/auth/csrf")).json();
  await ctx.request.post(base + "/api/auth/callback/password", {
    form: {
      csrfToken,
      identifier: "owner@example.invalid",
      password: "FixturePwd12345",
      agreed: "1",
    },
    maxRedirects: 0,
  });
  assert.equal((await (await ctx.request.get(base + "/api/auth/session")).json()).user.id, "1");
  await page.reload();
  await page.getByRole("button", { name: "Buy flash deal", exact: true }).click();
  await page.getByRole("dialog").waitFor();
  assert(new URL(page.url()).pathname.endsWith("/products/" + id + "/buy"));
  // No order/payment; close dialog, stop synthetic event, then check legacy redirect.
  await page.getByRole("dialog").getByRole("button", { name: "Cancel", exact: true }).click();
  await db.query("UPDATE flash_sale_sessions SET enabled=0 WHERE id=?", [session]);
  await page.goto(base + "/en/flash-sale/" + item.insertId);
  await page.waitForURL(
    (url) =>
      url.pathname.endsWith("/products/" + id + "/buy") &&
      url.searchParams.get("sku") === String(rows[0].id) &&
      !url.searchParams.has("flash"),
  );
  await page.getByRole("button", { name: "Add to cart", exact: true }).waitFor();
  assert.equal(await page.getByRole("button", { name: "Buy flash deal", exact: true }).count(), 0);
  console.log(
    "Integrated flash smoke: inactive homepage, live event outside shared HTML, homepage links selected SKU only, same-page confirmation, disabled legacy redirect; no order/payment.",
  );
} finally {
  if (session)
    await db
      .query("UPDATE flash_sale_sessions SET enabled=0 WHERE id=?", [session])
      .catch(() => {});
  await db.end();
  await browser.close();
}

await import("./test-integrated-auth-smoke.mjs");
