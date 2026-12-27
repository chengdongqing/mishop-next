import assert from "node:assert/strict";
import { chromium } from "playwright-core";
import mysql from "mysql2/promise";
const base = process.env.MISHOP_LEGAL_TEST_ORIGIN;
const database = new URL(process.env.DATABASE_URL || "mysql://invalid/");
if (
  !base ||
  !database.port ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(base) ||
  database.hostname !== "127.0.0.1" ||
  database.port === "3306" ||
  database.pathname !== "/mishop_test" ||
  !process.env.MISHOP_LEGAL_TEST_COOKIE
)
  throw Error("Isolated fixture required");
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  await context.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(base + "/") || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  await context.addCookies([
    {
      name: "authjs.session-token",
      value: process.env.MISHOP_LEGAL_TEST_COOKIE,
      url: base,
      httpOnly: true,
      sameSite: "Lax",
    },
    { name: "locale", value: "zh-CN", url: base },
  ]);
  const first = await context.newPage(),
    second = await context.newPage();
  for (const page of [first, second]) {
    const response = await page.goto(base + "/admin/legal", {
      waitUntil: "domcontentloaded",
      timeout: 60000,
    });
    assert.equal(response.status(), 200);
    await page.getByRole("textbox", { name: "Markdown 正文" }).waitFor();
  }
  const fixture = "# 仅隔离测试文档\n\n1.1 测试正文。\n\n## 第二节\n\n**测试加粗**";
  const other = "# 并发冲突测试\n\n另一个草稿";
  // Confirm hydration and exact editor contents before writing either draft.
  async function replace(page, value, title) {
    const input = page.getByRole("textbox", { name: "Markdown 正文" });
    for (let i = 0; i < 4; i++) {
      await input.fill(value);
      if (
        (await input.inputValue()) === value &&
        (await page.getByRole("heading", { name: title }).isVisible())
      )
        return;
      await page.waitForTimeout(350);
    }
    assert.equal(await input.inputValue(), value);
    await page.getByRole("heading", { name: title }).waitFor();
  }
  await replace(first, fixture, "仅隔离测试文档");
  await replace(second, other, "并发冲突测试");
  await first.getByRole("heading", { name: "仅隔离测试文档" }).waitFor();
  await first.getByRole("button", { name: "保存并发布" }).click();
  await first.getByText("文档已保存", { exact: true }).waitFor({ timeout: 30000 });
  await second.getByRole("button", { name: "保存并发布" }).click();
  await second.getByText(/此文档已被其他操作更新/).waitFor();
  assert.equal(await second.getByRole("textbox", { name: "Markdown 正文" }).inputValue(), other);
  const publicPage = await context.newPage();
  await publicPage.goto(base + "/legal/terms", { waitUntil: "domcontentloaded" });
  await publicPage.getByRole("heading", { name: "仅隔离测试文档" }).waitFor();
  assert.equal(await publicPage.locator("strong").textContent(), "测试加粗");
  await context.addCookies([{ name: "locale", value: "en", url: base }]);
  await publicPage.goto(base + "/legal/terms", { waitUntil: "domcontentloaded" });
  await publicPage.locator("article[lang=en] h1").waitFor();
  assert.notEqual(await publicPage.locator("article h1").textContent(), "仅隔离测试文档");
  await publicPage.goto(base + "/legal/help?lang=ar#account-recovery", {
    waitUntil: "domcontentloaded",
  });
  await publicPage.locator("article[lang=ar] #account-recovery").waitFor();
  const connection = await mysql.createConnection(database.toString());
  try {
    const [rows] = await connection.query(
      "SELECT kind,locale,revision,markdown FROM legal_documents WHERE kind='terms' AND locale='zh-CN'",
    );
    assert.equal(rows[0].revision, 2);
    assert.equal(rows[0].markdown, fixture);
    const [events] = await connection.query(
      "SELECT actor_id,resource,before_data,after_data FROM content_edit_events",
    );
    assert.equal(events.length, 1);
    assert.equal(events[0].actor_id, 1);
    assert.equal(events[0].resource, "legal_document");
  } finally {
    await connection.end();
  }
  const denied = await browser.newContext();
  await denied.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(base + "/") || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  await denied.addCookies([
    {
      name: "authjs.session-token",
      value: process.env.MISHOP_LEGAL_DENIED_COOKIE,
      url: base,
      httpOnly: true,
      sameSite: "Lax",
    },
    { name: "locale", value: "zh-CN", url: base },
  ]);
  const restricted = await denied.newPage();
  const res = await restricted.goto(base + "/admin/legal", { waitUntil: "domcontentloaded" });
  assert([200, 403].includes(res.status()), "unexpected response"); // Next streaming may already have sent 200 before forbidden().
  await restricted.getByRole("heading", { name: "没有访问权限" }).waitFor();
  assert.equal(await restricted.getByRole("textbox", { name: "Markdown 正文" }).count(), 0);
  console.log(
    "legal admin UI: shared live preview, real save, public publication, locale isolation, audit, concurrent conflict, denied permission PASS",
  );
} finally {
  await browser.close();
}
