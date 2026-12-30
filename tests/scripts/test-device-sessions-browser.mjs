import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import mysql from "mysql2/promise";
const base = process.env.MISHOP_DEVICE_TEST_ORIGIN;
const legacy = process.env.MISHOP_DEVICE_TEST_LEGACY;
if (!base || !/^http:\/\/127\.0\.0\.1:\d+$/.test(base) || !legacy)
  throw Error("isolated browser only");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const makeContext = async (userAgent) => {
    const ctx = await browser.newContext({
      viewport: { width: 390, height: 844 },
      userAgent,
      locale: "zh-CN",
    });
    await ctx.addCookies([{ name: "locale", value: "zh-CN", url: base }]);
    await ctx.route("**/*", (route) =>
      route.request().url().startsWith(base) || /^(data|blob):/.test(route.request().url())
        ? route.continue()
        : route.abort(),
    );
    return ctx;
  };
  const a = await makeContext(
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0 Safari/537.36",
  );
  const b = await makeContext("Mozilla/5.0 (X11; Linux x86_64; rv:120.0) Firefox/120.0");
  const old = await makeContext("Fixture old browser");
  async function login(ctx) {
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
    const session = await (await ctx.request.get(base + "/api/auth/session")).json();
    assert.equal(session.user.id, "1");
    assert.match(session.sessionId, /^[a-f0-9]{64}$/);
    return session;
  }
  const dbUrl = new URL(process.env.DATABASE_URL);
  assert.equal(dbUrl.hostname, "127.0.0.1");
  assert.notEqual(dbUrl.port, "3306");
  assert.equal(dbUrl.pathname, "/mishop_test");
  const connection = await mysql.createConnection(dbUrl.toString());
  await old.addCookies([
    { name: "authjs.session-token", value: legacy, url: base, httpOnly: true, sameSite: "Lax" },
  ]);
  await connection.query("RENAME TABLE auth_sessions TO auth_sessions_pending_fixture");
  try {
    const before = await (await old.request.get(base + "/api/auth/session")).json();
    assert.equal(before.user.id, "1");
    assert.equal(before.sessionId, undefined);
    const legacyPage = await old.newPage();
    await legacyPage.goto(base + "/account/devices");
    await legacyPage.getByText("暂时无法读取设备，请稍后重试。").waitFor();
    const missing = await makeContext("Fixture new login with missing registry");
    const { csrfToken } = await (await missing.request.get(base + "/api/auth/csrf")).json();
    await missing.request.post(base + "/api/auth/callback/password", {
      form: {
        csrfToken,
        identifier: "owner@example.invalid",
        password: "FixturePwd12345",
        agreed: "1",
      },
      maxRedirects: 0,
    });
    assert.equal(await (await missing.request.get(base + "/api/auth/session")).json(), null);
    await missing.close();
  } finally {
    await connection.query("RENAME TABLE auth_sessions_pending_fixture TO auth_sessions");
    await connection.end();
  }
  const first = await login(a),
    second = await login(b);
  assert.notEqual(first.sessionId, second.sessionId);
  await old.addCookies([
    { name: "authjs.session-token", value: legacy, url: base, httpOnly: true, sameSite: "Lax" },
  ]);
  const prev = await (await old.request.get(base + "/api/auth/session")).json();
  assert.equal(prev.user.id, "1");
  assert.equal(prev.sessionId, undefined);
  const prevPage = await old.newPage();
  await prevPage.goto(base + "/account/devices", { waitUntil: "domcontentloaded", timeout: 60000 });
  await prevPage.getByText(/当前登录早于设备登记功能/).waitFor();
  const page = await a.newPage();
  const errors = [];
  page.on("pageerror", (err) => errors.push(err.message));
  await page.goto(base + "/account", { waitUntil: "domcontentloaded", timeout: 60000 });
  const entry = page.getByRole("link", { name: "登录设备管理" });
  assert.equal(await entry.getAttribute("href"), "/account/devices");
  // Navigate the actual rendered account entry even while a fresh dev build hydrates.
  await page.goto(base + (await entry.getAttribute("href")), { waitUntil: "domcontentloaded" });
  console.log("Device page navigation and account entry verified");
  const main = page.locator("main");
  await main.getByText("macOS · Chrome").waitFor();
  await main.getByText("Linux · Firefox").waitFor();
  assert.equal(await main.getByText("当前设备", { exact: true }).count(), 1);
  assert.equal(
    await page.evaluate(() => document.documentElement.scrollWidth > innerWidth + 2),
    false,
  );
  const other = main.locator("li").filter({ hasText: "Linux · Firefox" });
  for (let attempt = 0; attempt < 5 && !(await page.getByRole("dialog").isVisible()); attempt++) {
    await other.getByRole("button", { name: "退出此设备" }).click();
    await page
      .getByRole("dialog")
      .waitFor({ state: "visible", timeout: 1500 })
      .catch(() => {});
  }
  await page.getByRole("dialog").locator("form button[type=submit]").click();
  await page.waitForURL("**/account/devices?result=revoked");
  console.log("Other device removed via UI");
  assert.equal(await (await b.request.get(base + "/api/auth/session")).json(), null);
  assert.equal(
    (await (await a.request.get(base + "/api/auth/session")).json()).sessionId,
    first.sessionId,
  );
  // Direct unlink bumps the account version, but only the trusted current
  // tracked device is moved to the new version without external OAuth.
  await page.goto(base + "/account");
  const unlink = main
    .locator("li")
    .filter({ hasText: "GitHub" })
    .getByRole("button", { name: "解绑" });
  for (let attempt = 0; attempt < 5 && !(await page.getByRole("dialog").isVisible()); attempt++) {
    await unlink.click();
    await page
      .getByRole("dialog")
      .waitFor({ state: "visible", timeout: 1500 })
      .catch(() => {});
  }
  await page.getByRole("dialog").locator("form button[type=submit]").click();
  await page.waitForURL("**/account?social=unbound");
  const renewed = await (await a.request.get(base + "/api/auth/session")).json();
  assert.equal(renewed.sessionId, first.sessionId);
  assert.equal(renewed.sessionVersion, 2);
  assert.equal(await (await old.request.get(base + "/api/auth/session")).json(), null);
  await page.goto(base + "/account/devices");
  const current = main
    .locator("li")
    .filter({ hasText: "macOS · Chrome" })
    .getByRole("button", { name: "退出此设备" });
  for (let attempt = 0; attempt < 5 && !(await page.getByRole("dialog").isVisible()); attempt++) {
    await current.click();
    await page
      .getByRole("dialog")
      .waitFor({ state: "visible", timeout: 1500 })
      .catch(() => {});
  }
  await page.getByRole("dialog").locator("form button[type=submit]").click();
  await page.waitForURL("**/auth/signin");
  assert.equal(await (await a.request.get(base + "/api/auth/session")).json(), null);
  assert.deepEqual(errors, []);
  console.log(
    "Browser device management PASS: migration-pending old JWT works/new login closed, 2 independent tracked logins, legacy session shown and retained, mobile layout, other session revoked, own tracked session survives trusted unlink then sign-out.",
  );
} finally {
  await browser.close();
}
