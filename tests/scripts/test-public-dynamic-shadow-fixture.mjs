import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { createServer } from "node:http";
import { readFileSync } from "node:fs";
import { parse, serialize } from "parse5";
const actualFile = process.env.MISHOP_ACTUAL_STORY_HTML;
let actual, actualModule;
if (actualFile) {
  if (!process.env.MISHOP_ACTUAL_STORY_JS) throw Error("Actual artifact source required");
  const doc = parse(readFileSync(actualFile, "utf8"));
  const find = (node, predicate) =>
    predicate(node) ? node : (node.childNodes ?? []).map((x) => find(x, predicate)).find(Boolean);
  const host = find(doc, (node) =>
    node.attrs?.some((attr) => attr.name === "data-dynamic-product-shadow"),
  );
  const content = host?.childNodes?.find((node) => node.tagName === "template")?.content;
  const style = content?.childNodes.find((node) => node.tagName === "style");
  const mount = content?.childNodes.find((node) => node.tagName === "div");
  if (!style || !mount) throw Error("Actual SSR shadow markup missing");
  actual = {
    html: serialize(mount),
    css: style.childNodes[0].value,
    version: "actual",
    moduleUrl: "/story.js",
  };
  actualModule = readFileSync(process.env.MISHOP_ACTUAL_STORY_JS, "utf8");
}
import { chromium } from "playwright-core";
const client = execFileSync(
  "node_modules/.bin/esbuild",
  [
    "tests/scripts/test-public-dynamic-shadow-fixture-client.tsx",
    "--bundle",
    "--platform=browser",
    "--target=es2022",
    "--jsx=automatic",
    "--define:ACTUAL_STORY=" + (actual ? JSON.stringify(actual) : "undefined"),
  ],
  { encoding: "utf8", maxBuffer: 16 * 1024 * 1024 },
);
const storyModule =
  actualModule ??
  "export default function createStory(React){return function Story(){const [count,setCount]=React.useState(0);return React.createElement('section',{},React.createElement('h1',{},'Shadow story'),React.createElement('button',{onClick:()=>setCount(count+1)},'Count '+count),React.createElement('div',{style:{height:1400}},'Flow'))}}";
const server = createServer((req, res) => {
  if (req.url === "/client.js") {
    res.setHeader("Content-Type", "text/javascript; charset=utf-8");
    res.end(client);
  } else if (req.url === "/story.js") {
    res.setHeader("Content-Type", "text/javascript; charset=utf-8");
    res.end(storyModule);
  } else {
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    res.end(
      actual
        ? '<!doctype html><html><head><style>h1{color:rgb(99,88,77)}body{margin:0}</style></head><body><h1 id="outer">Outer title</h1><div id="app"><div data-dynamic-product-shadow="" class="block w-full"><template shadowrootmode="open"><style data-story-style>' +
            actual.css.replace(/<(?=\/style)/gi, "\\3c ") +
            "</style><div data-story-mount>" +
            actual.html +
            '</div></template></div></div><script src="/client.js"></script></body></html>'
        : '<!doctype html><html><head><style>h1{color:rgb(99,88,77)}body{margin:0}</style></head><body><h1 id="outer">Outer title</h1><div id="app"><div data-dynamic-product-shadow="" class="block w-full"><template shadowrootmode="open"><style data-story-style>h1 { color: rgb(12, 34, 56) }</style><div data-story-mount><section><h1>Shadow story</h1><button>Count 0</button><div style="height:1400px">Flow</div></section></div></template></div></div><script src="/client.js"></script></body></html>',
    );
  }
});
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + server.address().port;
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
});
try {
  const page = await browser.newPage({ viewport: { width: 1000, height: 700 } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  if (actual)
    await page.route("**/*", (route) => {
      const q = route.request(),
        url = q.url();
      if (url.startsWith(origin + "/")) return route.continue();
      if (
        url.startsWith("https://cdn.cnbj1.fds.api.mi-img.com/product-images/") &&
        q.resourceType() === "image"
      )
        return route.fulfill({
          status: 200,
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="2560" height="1249"/>',
        });
      return route.abort();
    });
  const loaded = page.waitForResponse((r) => r.url() === origin + "/story.js", { timeout: 10000 });
  await page.goto(origin);
  const host = page.locator("[data-dynamic-product-shadow]");
  if (actual) {
    await host.waitFor();
    await loaded;
    const filter = host.locator(".section8 .tab_item").nth(1);
    await filter.scrollIntoViewIfNeeded();
    await filter.click();
    await page.waitForFunction(
      () =>
        document
          .querySelector("[data-dynamic-product-shadow]")
          ?.shadowRoot?.querySelectorAll(".section8 .tab_item")[1]
          ?.getAttribute("aria-pressed") === "true",
    );
    const section = host.locator(".section4");
    await section.scrollIntoViewIfNeeded();
    await page.waitForFunction(() =>
      document
        .querySelector("[data-dynamic-product-shadow]")
        ?.shadowRoot?.querySelector(".section4")
        ?.classList.contains("active"),
    );
    const play = host.getByRole("button", { name: "打开影片预览" });
    await play.scrollIntoViewIfNeeded();
    await play.click();
    await host.getByRole("dialog", { name: "影片预览" }).waitFor();
    await host.getByRole("button", { name: "关闭影片", exact: true }).click();
    await host.getByRole("dialog", { name: "影片预览" }).waitFor({ state: "detached" });
    console.log(
      "ACTUAL STORED XIAOMI ARTIFACT PASS: filter state, IntersectionObserver active, video modal open and close.",
    );
    await page.evaluate(() => scrollTo(0, 0));
  } else {
    const btn = host.getByRole("button", { name: "Count 0" });
    await btn.waitFor();
    await loaded;
    await btn.click();
    await host.getByRole("button", { name: "Count 1" }).waitFor({ timeout: 5000 });
    assert.equal(
      await host.getByRole("heading").evaluate((x) => getComputedStyle(x).color),
      "rgb(12, 34, 56)",
    );
  }
  assert.equal(
    await page.locator("#outer").evaluate((x) => getComputedStyle(x).color),
    "rgb(99, 88, 77)",
  );
  await page.mouse.move(300, 500);
  await page.mouse.wheel(0, 600);
  await page.waitForFunction(() => scrollY > 100);
  assert.equal(await host.evaluate((el) => el.shadowRoot.mode), "open");
  assert.equal(await page.locator("iframe").count(), 0);
  await page.evaluate(() => window.openHtml());
  await host.getByRole("heading", { name: "Static HTML" }).waitFor();
  assert.equal(
    await host.getByRole("heading").evaluate((x) => getComputedStyle(x).color),
    "rgb(22, 44, 66)",
  );
  assert.equal(
    await page.locator("#outer").evaluate((x) => getComputedStyle(x).color),
    "rgb(99, 88, 77)",
  );
  assert.deepEqual(errors, []);
  console.log(
    "PUBLIC SHADOW PASS: React hydrated state, external ES module, CSS isolation, natural scroll, CSR HTML replacement.",
  );
} finally {
  await browser.close();
  server.close();
}
