import assert from "node:assert/strict";
import { chromium } from "playwright-core";
const origin = process.env.MISHOP_TEST_ORIGIN;
const id = process.env.MISHOP_EVENT_TEST_PRODUCT_ID;
if (
  process.env.MISHOP_EVENT_CACHE_FIXTURE !== "1" ||
  !origin ||
  !/^http:\/\/127\.0\.0\.1:\d+$/.test(origin) ||
  !id ||
  !/^\d+$/.test(id)
)
  throw Error("Only isolated explicitly seeded event cache fixture allowed");
const slug = "ssg-fixture-template";
const locales = ["zh-CN", "zh-TW", "en", "ar"];
const browser = await chromium.launch({
  headless: true,
  executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
async function read(path) {
  const r = await fetch(origin + path, { redirect: "manual" });
  return { status: r.status, cache: r.headers.get("x-nextjs-cache"), html: await r.text() };
}
async function checkReviews(total) {
  for (const locale of locales)
    for (const ref of [slug, id]) {
      const path = "/" + locale + "/products/" + ref + "/reviews";
      const row = await read(path);
      assert.equal(row.status, 200, path);
      assert(
        row.html.includes('data-review-total="' + total + '"'),
        path + " wrong public aggregate",
      );
    }
}
async function checkProduct(name, description) {
  for (const locale of locales)
    for (const suffix of ["", "/specs", "/reviews", "/buy"]) {
      const path = "/" + locale + "/products/" + slug + suffix;
      const row = await read(path);
      assert.equal(row.status, 200, path);
      assert(row.html.includes(name), path + " stale title");
      if (description && suffix !== "/reviews")
        assert(row.html.includes(description), path + " stale introduction");
    }
}
try {
  for (const locale of locales)
    for (const suffix of ["", "/specs", "/reviews"]) {
      const path = "/" + locale + "/products/" + slug + suffix;
      await read(path);
      const warm = await read(path);
      assert.equal(warm.status, 200, path);
      assert.equal(warm.cache, "HIT", path + " must be cached");
    }
  await checkReviews(1);
  const ctx = await browser.newContext({ viewport: { width: 1440, height: 960 }, locale: "zh-CN" });
  await ctx.addCookies([{ name: "locale", value: "zh-CN", url: origin }]);
  await ctx.route("**/*", (r) =>
    r
      .request()
      .url()
      .startsWith(origin + "/") || /^(data|blob):/.test(r.request().url())
      ? r.continue()
      : r.abort(),
  );
  const page = await ctx.newPage();
  const { csrfToken } = await (await ctx.request.get(origin + "/api/auth/csrf")).json();
  await ctx.request.post(origin + "/api/auth/callback/password", {
    form: {
      csrfToken,
      identifier: "owner@example.invalid",
      password: "FixturePwd12345",
      agreed: "1",
    },
    maxRedirects: 0,
  });
  assert.equal((await (await ctx.request.get(origin + "/api/auth/session")).json()).user.id, "1");
  await page.goto(origin + "/admin/reviews");
  const article = page.locator("article").filter({ hasText: "SSG_PUBLIC_REVIEW_FIXTURE" });
  await article.getByRole("button", { name: "隐藏违规评价", exact: true }).click();
  await article.locator("textarea").fill("隔离测试：模拟违规内容审核");
  await article.getByRole("button", { name: "确认隐藏", exact: true }).click();
  await article.getByRole("button", { name: "恢复展示", exact: true }).waitFor();
  await checkReviews(0);
  await article.getByRole("button", { name: "恢复展示", exact: true }).click();
  await article.locator("textarea").fill("隔离测试：恢复公开评价");
  await article.getByRole("button", { name: "确认恢复", exact: true }).click();
  await article.getByRole("button", { name: "隐藏违规评价", exact: true }).waitFor();
  await checkReviews(1);
  console.log(
    "Review moderation immediately regenerated all four locale and ID/slug alias aggregates.",
  );
  await page.goto(origin + "/admin/products/" + id);
  const changePublication = async (action, name, nextAction) => {
    const button = page.getByRole("button", { name: action + name, exact: true });
    await button.click();
    await page.getByRole("dialog").getByRole("button", { name: action, exact: true }).click();
    await page.getByRole("button", { name: nextAction + name, exact: true }).waitFor();
  };
  await changePublication("下架", "SSG_FIXTURE_TEMPLATE", "上架");
  for (const locale of locales)
    for (const suffix of ["", "/specs", "/reviews", "/buy"]) {
      const path = "/" + locale + "/products/" + slug + suffix;
      const row = await read(path);
      // A streamed not-found response keeps HTTP 200 and includes a noindex marker.
      assert(
        row.status === 404 ||
          (row.status === 200 && /<meta name="robots" content="noindex"/.test(row.html)),
        path + " withdrawn product still renders (cache " + row.cache + ")",
      );
      assert(
        !row.html.includes("SSG_FIXTURE_ORIGINAL_DESCRIPTION"),
        path + " served stale content",
      );
    }
  const editName = "SSG_FIXTURE_TEMPLATE_EDITED";
  const editDescription = "SSG_FIXTURE_UPDATED_DESCRIPTION";
  await page.locator('input[name="name"]').fill(editName);
  await page.locator('textarea[name="description"]').fill(editDescription);
  await page.locator('form button[type="submit"]').click();
  await page.getByRole("button", { name: "上架" + editName, exact: true }).waitFor();
  await page.reload();
  await changePublication("上架", editName, "下架");
  await checkProduct(editName, editDescription);
  await checkReviews(1);
  // Once regenerated, nothing changed. A second request hits persistent cache.
  for (const locale of locales)
    for (const suffix of ["", "/specs", "/reviews"]) {
      const path = "/" + locale + "/products/" + slug + suffix;
      assert.equal((await read(path)).cache, "HIT", path + " should reuse regenerated HTML");
    }
  console.log(
    "All four locale product overview/spec/reviews invalidated on withdrawal/edit/publish, then reused HIT without time-based regeneration.",
  );
} finally {
  await browser.close();
}
