import assert from "node:assert/strict";
import mysql from "mysql2/promise";
import { chromium } from "playwright-core";
const base = process.env.AUTH_URL;
assert(/^http:\/\/127\.0\.0\.1:\d+$/.test(base));
assert(!["3000", "3100"].includes(new URL(base).port));
const dburl = new URL(process.env.DATABASE_URL);
assert.equal(process.env.MISHOP_FLASH_FIXTURE, "1");
assert.equal(dburl.hostname, "127.0.0.1");
assert.equal(dburl.pathname, "/mishop_test");
assert.notEqual(dburl.port, "3306");
const product = Number(process.env.FLASH_PRODUCT),
  sku = Number(process.env.FLASH_SKU),
  title = "FLASH_BROWSER_EVENT";
const b = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
const db = await mysql.createConnection(dburl.href);
const [[fixture]] = await db.query(
  "SELECT p.name,k.name AS sku FROM products p JOIN product_skus k ON k.product_id=p.id WHERE p.id=? AND k.id=?",
  [product, sku],
);
assert.equal(fixture?.name, "FLASH_BROWSER_PRODUCT");
assert.equal(fixture?.sku, "FIXTURE SKU");
try {
  const guest = await b.newContext({ locale: "en-US", viewport: { width: 1450, height: 900 } });
  await guest.route("**/*", (r) =>
    r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  const g = await guest.newPage();
  await g.goto(base + "/en");
  assert.equal(await g.locator("[data-flash-sale]").count(), 0);
  await guest.close();
  const ctx = await b.newContext({ locale: "en-US", viewport: { width: 1450, height: 900 } });
  await ctx.addCookies([{ name: "locale", value: "en", url: base }]);
  // Real Auth.js login is required by the registered Redis session boundary.
  const email = process.env.MISHOP_SEED_ADMIN_EMAIL,
    password = process.env.MISHOP_SEED_ADMIN_PASSWORD;
  assert(email && password, "isolated seeded administrator credentials required");
  const { csrfToken } = await (await ctx.request.get(base + "/api/auth/csrf")).json();
  await ctx.request.post(base + "/api/auth/callback/password", {
    form: { csrfToken, identifier: email, password, agreed: "1" },
    maxRedirects: 0,
  });
  const session = await (await ctx.request.get(base + "/api/auth/session")).json();
  assert.equal(session.user.id, "1");
  await ctx.route("**/*", (r) =>
    r.request().url().startsWith(base) || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  const p = await ctx.newPage();
  const errors = [];
  p.on("pageerror", (e) => errors.push(e.message));
  await p.goto(base + "/admin/flash-sales");
  await p.waitForLoadState("networkidle").catch(() => {});
  const newButton = p.getByRole("button", { name: "New event", exact: true });
  const drawer = p.getByRole("dialog", { name: "New event" });
  await newButton.click();
  if (!(await drawer.isVisible())) {
    await p.waitForTimeout(500);
    if (!(await drawer.isVisible())) await newButton.click();
  }
  try {
    await drawer.waitFor({ timeout: 8000 });
  } catch (e) {
    console.log(
      "flash admin probe",
      p.url(),
      await p.getByRole("dialog").count(),
      (await p.locator("body").innerText()).slice(0, 2000),
      errors,
    );
    throw e;
  }
  await drawer.locator("#flash-event-title").fill(title);
  await drawer.getByRole("button", { name: "Add product variants", exact: true }).first().click();
  const picker = p.getByRole("dialog", { name: "Choose variants for the event" });
  await picker
    .getByRole("textbox", { name: "Search products, variants or IDs" })
    .fill("FIXTURE SKU");
  const productOption = picker.getByRole("button", { name: /FLASH_BROWSER_PRODUCT/ });
  await productOption.waitFor();
  await productOption.focus();
  await productOption.press("Enter");
  const variant = picker.getByRole("checkbox", {
    name: "FLASH_BROWSER_PRODUCT / FIXTURE SKU",
    exact: true,
  });
  await variant.waitFor();
  await variant.focus();
  await variant.press("Space");
  assert(await variant.isChecked());
  await picker.getByRole("button", { name: "Add selected variants (1)" }).click();
  await picker.waitFor({ state: "hidden" });
  const row = drawer.locator(`[data-flash-sku="${sku}"]`);
  await row.waitFor();
  await row.getByRole("spinbutton", { name: /Flash price/ }).fill("100.00");
  await row.getByRole("spinbutton", { name: /Event stock/ }).fill("6");
  await row.getByRole("spinbutton", { name: /Per customer limit/ }).fill("1");
  await drawer.getByRole("switch", { name: "Enabled" }).click();
  await drawer.getByRole("button", { name: "Save event", exact: true }).click();
  await drawer.getByText("Offer price must be below regular price", { exact: true }).waitFor();
  assert(await drawer.isVisible());
  await row.getByRole("spinbutton", { name: /Flash price/ }).fill("49.00");
  await drawer.getByRole("button", { name: "Save event", exact: true }).click();
  await drawer.waitFor({ state: "hidden", timeout: 15000 });
  await p.locator("[data-flash-event]").filter({ hasText: title }).first().waitFor();
  const [[activity]] = await db.query(
    "SELECT i.id,s.enabled FROM flash_sale_items i JOIN flash_sale_sessions s ON s.id=i.session_id WHERE s.title=?",
    [title],
  );
  assert.equal(activity.enabled, 1);
  const item = activity.id;
  console.log("English AntD operations UI created and enabled actual event");
  const html = await fetch(base + "/en");
  const text = await html.text();
  assert.equal(html.status, 200);
  assert(!text.includes(title));
  console.log(
    "Shared homepage HTML cache:",
    html.headers.get("x-nextjs-cache"),
    "does not contain live activity",
  );
  await p.goto(base + "/en");
  await p
    .locator("[data-flash-sale]")
    .getByText(title, { exact: true })
    .first()
    .waitFor({ timeout: 20000 });
  await p.locator("[data-flash-sale]").getByText(/49/).first().waitFor();
  assert(await p.locator("[data-flash-sale] [role=timer]").count());
  const card = p
    .locator('[data-flash-sale] a[href*="?sku="]')
    .filter({ hasText: "FLASH_BROWSER_PRODUCT" });
  await card.waitFor();
  const href = await card.getAttribute("href");
  assert(href);
  assert.equal(new URL(href, base).searchParams.get("sku"), String(sku));
  assert(!new URL(href, base).searchParams.has("flash"));
  await card.click();
  await p.waitForURL(
    (url) =>
      url.pathname.endsWith("/products/" + product + "/buy") &&
      url.searchParams.get("sku") === String(sku),
  );
  await p.getByText("FLASH_BROWSER_EVENT", { exact: true }).waitFor();
  assert.equal(await p.getByRole("button", { name: "Buy flash deal", exact: true }).count(), 0);
  const add = p.getByRole("button", { name: "Add to cart", exact: true });
  await add.waitFor();
  await add.click();
  await p.waitForURL(/\/cart\/success\//, { timeout: 20000 });
  await p.goto(base + "/cart");
  await p.getByText("FLASH_BROWSER_PRODUCT", { exact: false }).first().waitFor();
  await p.getByRole("button", { name: "Checkout", exact: true }).click();
  await p.waitForURL(/\/cart\/checkout/, { timeout: 20000 });
  await p
    .locator("#checkout-addresses")
    .getByRole("button", { name: /Fixture Recipient/ })
    .first()
    .click();
  await p.getByRole("button", { name: "Place order", exact: true }).click();
  await p.waitForURL(/\/orders\/pay\?id=\d+/, { timeout: 20000 });
  const orderId = Number(new URL(p.url()).searchParams.get("id"));
  const [[order]] = await db.query(
    "SELECT a.unit_price,a.ordinary_price,a.quantity,o.payable_amount,k.stocks,i.reserved FROM flash_sale_allocations a JOIN orders o ON o.id=a.order_id JOIN flash_sale_items i ON i.id=a.item_id JOIN product_skus k ON k.id=i.sku_id WHERE a.order_id=?",
    [orderId],
  );
  assert.equal(order.unit_price, "49.00");
  assert.equal(order.payable_amount, "49.00");
  assert.equal(order.ordinary_price, "100.00");
  assert.equal(order.stocks, 7);
  assert.equal(order.reserved, 1);
  console.log(
    "Real checkout created ordinary unpaid order; both stock quantities and snapshot correct",
  );
  await p.goto(base + "/orders/" + orderId);
  await p.getByText(/FLASH_BROWSER_EVENT/).waitFor();
  await p.goto(base + "/ar/products/" + product + "/buy");
  assert.equal(await p.locator("html").getAttribute("dir"), "rtl");
  await p.getByText(title, { exact: true }).waitFor({ timeout: 15000 });
  await p.getByRole("button", { name: "أضف إلى السلة", exact: true }).waitFor();
  await p.goto(base + "/admin/flash-sales");
  const eventCard = p.locator("[data-flash-event]").filter({ hasText: title }).first();
  await eventCard.getByRole("button", { name: "Disable event", exact: true }).click();
  const toggle = p.getByRole("dialog", { name: "Disable event" });
  await toggle.getByRole("button", { name: "Disable event", exact: true }).click();
  await toggle.waitFor({ state: "hidden", timeout: 15000 });
  const [[off]] = await db.query("SELECT enabled FROM flash_sale_sessions WHERE title=?", [title]);
  assert.equal(off.enabled, 0);
  // Only synthetic rows, after original checkout was already verified. Exercise edit selection.
  const [secondInsert] = await db.query(
    "INSERT INTO product_skus(product_id,name,price,picture_url,gallery,attributes,stocks) VALUES(?,'SECOND FIXTURE SKU',80,'/logo.png',JSON_ARRAY(),JSON_ARRAY(),5)",
    [product],
  );
  const [thirdInsert] = await db.query(
    "INSERT INTO product_skus(product_id,name,price,picture_url,gallery,attributes,stocks) VALUES(?,'THIRD FIXTURE SKU',90,'/logo.png',JSON_ARRAY(),JSON_ARRAY(),3)",
    [product],
  );
  const second = Number(secondInsert.insertId),
    third = Number(thirdInsert.insertId);
  const [hiddenProduct] = await db.query(
    "INSERT INTO products(name,picture_url,price,category_id,enabled) VALUES('FLASH_UNPUBLISHED_PRODUCT','/logo.png',100,1,0)",
  );
  await db.query(
    "INSERT INTO product_skus(product_id,name,price,picture_url,gallery,attributes,stocks) VALUES(?,'UNPUBLISHED FIXTURE SKU',100,'/logo.png',JSON_ARRAY(),JSON_ARRAY(),5)",
    [hiddenProduct.insertId],
  );
  await eventCard.getByRole("button", { name: "Edit", exact: true }).click();
  const editor = p.getByRole("dialog", { name: `Edit · ${title}` });
  await editor.locator(`[data-flash-sku="${sku}"]`).waitFor();
  assert.equal(
    await editor.getByRole("button", { name: "Remove FIXTURE SKU", exact: true }).count(),
    0,
  );
  await editor.getByRole("button", { name: "Add product variants", exact: true }).click();
  let pick = p.getByRole("dialog", { name: "Choose variants for the event" });
  await pick
    .getByRole("textbox", { name: "Search products, variants or IDs" })
    .fill("FLASH_UNPUBLISHED_PRODUCT");
  await pick.getByRole("button", { name: /FLASH_UNPUBLISHED_PRODUCT/ }).click();
  const unavailable = pick.getByRole("checkbox", {
    name: "FLASH_UNPUBLISHED_PRODUCT / UNPUBLISHED FIXTURE SKU",
    exact: true,
  });
  await unavailable.waitFor();
  assert(await unavailable.isDisabled());
  await pick
    .getByRole("textbox", { name: "Search products, variants or IDs" })
    .fill("FLASH_BROWSER_PRODUCT");
  await pick.getByRole("button", { name: /FLASH_BROWSER_PRODUCT/ }).click();
  const already = pick.getByRole("checkbox", {
    name: "FLASH_BROWSER_PRODUCT / FIXTURE SKU",
    exact: true,
  });
  await already.waitFor();
  assert(await already.isDisabled());
  assert(await already.isChecked());
  await pick.getByRole("checkbox", { name: "Select available variants on this page" }).check();
  await pick.getByRole("button", { name: "Add selected variants (2)" }).click();
  await pick.waitFor({ state: "hidden" });
  const secondRow = editor.locator(`[data-flash-sku="${second}"]`);
  await secondRow.waitFor();
  await editor
    .locator(`[data-flash-sku="${third}"]`)
    .getByRole("button", { name: /Remove THIRD FIXTURE SKU/ })
    .click();
  assert.equal(await editor.locator(`[data-flash-sku="${third}"]`).count(), 0);
  await secondRow.getByRole("spinbutton", { name: /Flash price/ }).fill("39.00");
  await secondRow.getByRole("spinbutton", { name: /Event stock/ }).fill("5");
  await p.emulateMedia({ colorScheme: "dark" });
  await p.setViewportSize({ width: 390, height: 844 });
  await p.locator("html.dark").waitFor();
  await p.waitForTimeout(500);
  const bounds = await p.locator(".ant-drawer-section:visible").boundingBox();
  console.log(
    "mobile drawer dimensions",
    bounds,
    await p.evaluate(() => ({ innerWidth, clientWidth: document.documentElement.clientWidth })),
  );
  assert(bounds && bounds.width <= 391);
  const background = await p
    .locator(".ant-drawer-section:visible")
    .evaluate((el) => getComputedStyle(el).backgroundColor);
  assert.notEqual(background, "rgb(255, 255, 255)");
  await editor.getByRole("button", { name: "Add product variants", exact: true }).click();
  pick = p.getByRole("dialog", { name: "Choose variants for the event" });
  await pick.waitFor();
  const modalBounds = await p.locator(".ant-modal-container:visible").boundingBox();
  if (process.env.FLASH_SCREENSHOT_PATH)
    await p.screenshot({ path: process.env.FLASH_SCREENSHOT_PATH });
  assert(modalBounds && modalBounds.width <= 390);
  await pick.getByRole("button", { name: "Cancel", exact: true }).click();
  await pick.waitFor({ state: "hidden" });
  await p.setViewportSize({ width: 1450, height: 900 });
  await editor.getByRole("button", { name: "Save event", exact: true }).click();
  await editor.waitFor({ state: "hidden", timeout: 15000 });
  const [savedItems] = await db.query(
    "SELECT sku_id,price,capacity,reserved FROM flash_sale_items WHERE session_id=(SELECT id FROM flash_sale_sessions WHERE title=?) ORDER BY sku_id",
    [title],
  );
  assert.equal(savedItems.length, 2);
  assert.equal(savedItems[0].price, "49.00");
  assert.equal(savedItems[0].reserved, 1);
  assert.equal(savedItems[1].price, "39.00");
  assert.equal(savedItems[1].capacity, 5);
  console.log(
    "Remote product/SKU search, keyboard selection, multi-select, ineligible prohibition, persisted lock, fresh-row removal, narrow/dark Drawer and edit/no mutation of original reserved quantity verified",
  );
  await p.goto(base + "/en/flash-sale/" + item);
  await p.waitForURL(
    (url) =>
      url.pathname.endsWith("/products/" + product + "/buy") &&
      url.searchParams.get("sku") === String(sku) &&
      !url.searchParams.has("flash"),
  );
  await p.getByRole("button", { name: "Add to cart", exact: true }).waitFor();
  assert.equal(await p.getByRole("button", { name: "Buy flash deal", exact: true }).count(), 0);
  assert.equal(errors.length, 0, errors.join("; "));
  console.log(
    "RTL product detail and admin stop confirmed; disabled event cannot purchase; no page errors",
  );
  await ctx.close();
} finally {
  await db.end();
  await b.close();
}
