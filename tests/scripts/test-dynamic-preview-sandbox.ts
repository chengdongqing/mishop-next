import {
  previewBridgeCsp,
  previewBridgeDocument,
} from "../../src/modules/admin/dynamic-page/preview-bridge";
import assert from "node:assert/strict";
import { XIAOMI_MEDIA_PREFIX } from "../../src/modules/admin/dynamic-page/media-policy";
import { readFile } from "node:fs/promises";
import { createServer } from "node:http";
import { chromium } from "playwright-core";
import {
  dynamicPreviewDocument,
  type DynamicCompilerAssets,
} from "../../src/modules/admin/dynamic-page/preview";
if (process.env.MISHOP_DYNAMIC_EDITOR_TEST !== "1")
  throw Error("Explicit isolated preview test required");
const assets = JSON.parse(
  await readFile("scripts/dist/dynamic-page-editor/assets.json", "utf8"),
) as DynamicCompilerAssets;
const server = createServer((req, res) => {
  res.setHeader("Content-Type", "text/html");
  if (req.url === "/bridge") {
    res.setHeader("Content-Security-Policy", previewBridgeCsp);
    res.end(previewBridgeDocument);
  } else res.end('<iframe sandbox="allow-scripts" src="/bridge" id="preview"></iframe>');
});
await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = "http://127.0.0.1:" + (server.address() as import("node:net").AddressInfo).port;
const browser = await chromium.launch({
  headless: true,
  executablePath:
    process.env.CHROME_EXECUTABLE || "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  args: ["--no-first-run", "--disable-background-networking"],
});
try {
  const page = await browser.newPage();
  const attempted: string[] = [];
  await page.route("**/*", (route) => {
    const url = route.request().url();
    if (url.startsWith(origin + "/")) return route.continue();
    attempted.push(url);
    // Never fetch the CDN. A synthetic response verifies the CSP lets only the
    // authorized media request reach the browser's interception boundary.
    if (url.startsWith(XIAOMI_MEDIA_PREFIX) && url.includes("allowed-media-test")) {
      if (url.includes(".mp4"))
        return route.fulfill({ status: 200, contentType: "video/mp4", body: Buffer.alloc(0) });
      return route.fulfill({
        status: 200,
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8"><rect width="8" height="8" fill="green"/></svg>',
      });
    }
    return route.abort();
  });
  await page.goto(origin + "/");
  const doc = dynamicPreviewDocument(
    assets.runtime,
    {
      js: "",
      css: "h1{color:rgb(0,120,30)}",
      html: "<h1>Safe HTML</h1><img src='http://127.0.0.1:9/no-network'>",
    },
    "html",
  );
  await page.locator("#preview").evaluate((el, srcDoc) => {
    (el as HTMLIFrameElement).contentWindow?.postMessage(
      { type: "mishop-dynamic-preview", document: srcDoc },
      "*",
    );
  }, doc);
  const frame = page.frameLocator("#preview").frameLocator("iframe[data-story-content]");
  const title = frame.getByRole("heading", { name: "Safe HTML" });
  await title.waitFor({ timeout: 15000 });
  assert.equal(await title.evaluate((el) => getComputedStyle(el).color), "rgb(0, 120, 30)");
  assert.equal(await title.evaluate((el) => !!(el.getRootNode() as ShadowRoot).host), true);
  assert(
    !attempted.some((url) => url.includes("no-network")),
    "preview unexpectedly requested an external image",
  );
  const media = dynamicPreviewDocument(
    assets.runtime,
    {
      html:
        '<h1>Allowed media</h1><img alt="image example" src="' +
        XIAOMI_MEDIA_PREFIX +
        '3.jpg?allowed-media-test"><video preload="metadata" muted src="' +
        XIAOMI_MEDIA_PREFIX +
        'video_show.mp4?allowed-media-test"></video><img src="https://unrelated.invalid/external-image.png">',
      css:
        "h1{height:60px;background-image:url(" +
        XIAOMI_MEDIA_PREFIX +
        "14554.png?allowed-media-test)}",
      js: "",
    },
    "html",
  );
  await page
    .locator("#preview")
    .evaluate(
      (el, srcDoc) =>
        (el as HTMLIFrameElement).contentWindow?.postMessage(
          { type: "mishop-dynamic-preview", document: srcDoc },
          "*",
        ),
      media,
    );
  await frame.getByRole("heading", { name: "Allowed media" }).waitFor();
  await frame.getByAltText("image example").evaluate((el) => (el as HTMLImageElement).decode());
  await page.waitForTimeout(500);
  assert(attempted.some((url) => url.includes("3.jpg?allowed-media-test")));
  assert(attempted.some((url) => url.includes("14554.png?allowed-media-test")));
  assert(attempted.some((url) => url.includes("video_show.mp4?allowed-media-test")));
  assert(attempted.some((url) => url.includes("external-image")));
  const attackKnown = dynamicPreviewDocument(
    assets.runtime,
    {
      html: "",
      css: "",
      js:
        "exports.default=function Story(){React.useEffect(()=>{const tag=document.createElement('script');tag.src=" +
        JSON.stringify(XIAOMI_MEDIA_PREFIX + "3.jpg?script-blocked") +
        ";document.head.appendChild(tag);window.fetch(" +
        JSON.stringify(XIAOMI_MEDIA_PREFIX + "3.jpg?fetch-blocked") +
        ").catch(()=>{});window.location.href=" +
        JSON.stringify(XIAOMI_MEDIA_PREFIX + "3.jpg?navigation-blocked") +
        ";},[]);return React.createElement('h1',{},'Sandboxed known host');};",
    },
    "tsx",
  );
  await page
    .locator("#preview")
    .evaluate(
      (el, srcDoc) =>
        (el as HTMLIFrameElement).contentWindow?.postMessage(
          { type: "mishop-dynamic-preview", document: srcDoc },
          "*",
        ),
      attackKnown,
    );
  await page.waitForTimeout(500);
  assert(!attempted.some((url) => /script-blocked|fetch-blocked|navigation-blocked/.test(url)));
  const attack = dynamicPreviewDocument(
    assets.runtime,
    {
      html: "",
      css: "",
      js: "exports.default = function Story(){React.useEffect(()=>{window.location.href='http://127.0.0.1:9/no-navigation'},[]);return React.createElement('h1',{},'Sandboxed');};",
    },
    "tsx",
  );
  await page.locator("#preview").evaluate((el, srcDoc) => {
    (el as HTMLIFrameElement).contentWindow?.postMessage(
      { type: "mishop-dynamic-preview", document: srcDoc },
      "*",
    );
  }, attack);
  // Let the deliberately hostile component attempt self-navigation. The fixed
  // outer wrapper must block it before a network request can occur.
  await page.waitForTimeout(1200);
  assert(
    !attempted.some((url) => url.includes("no-navigation")),
    "preview attempted external navigation",
  );
  // A hostile self-navigation can leave Chromium's blocked-document CSP
  // attached to the old nested frame. Start a fresh preview instance for the
  // independent positive media and interaction cases, as the previous
  // standalone publication envelope test did.
  await page.goto(origin + "/?positive");
  const previewedHtml = dynamicPreviewDocument(
    assets.runtime,
    {
      js: "",
      css: "h1{color:rgb(0,120,30)}",
      html:
        '<h1>Static snapshot</h1><img alt="published media" src="' +
        XIAOMI_MEDIA_PREFIX +
        '3.jpg?allowed-media-test-published">',
    },
    "html",
  );
  await page.locator("#preview").evaluate((el, value) => {
    (el as HTMLIFrameElement).contentWindow?.postMessage(
      { type: "mishop-dynamic-preview", document: value },
      "*",
    );
  }, previewedHtml);
  const snapshot = page
    .frameLocator("#preview")
    .frameLocator("iframe[data-story-content]")
    .getByRole("heading", { name: "Static snapshot" });
  await snapshot.waitFor({ timeout: 15000 });
  assert.equal(await snapshot.evaluate((el) => getComputedStyle(el).color), "rgb(0, 120, 30)");
  await page
    .frameLocator("#preview")
    .frameLocator("iframe[data-story-content]")
    .getByAltText("published media")
    .evaluate((el) => (el as HTMLImageElement).decode());
  assert(attempted.some((url) => url.includes("allowed-media-test-published")));
  const interactive = dynamicPreviewDocument(
    assets.runtime,
    {
      js: "exports.default=function Story(){const [n,setN]=React.useState(0);return React.createElement('button',{onClick:()=>setN(n+1)},'Clicks '+n);};",
      css: "button{color:rgb(0,120,30)}",
      html: "<button>Clicks 0</button>",
    },
    "tsx",
  );
  await page.locator("#preview").evaluate((el, value) => {
    (el as HTMLIFrameElement).contentWindow?.postMessage(
      { type: "mishop-dynamic-preview", document: value },
      "*",
    );
  }, interactive);
  const button = page
    .frameLocator("#preview")
    .frameLocator("iframe[data-story-content]")
    .getByRole("button", { name: "Clicks 0" });
  await button.waitFor();
  await button.click();
  await page
    .frameLocator("#preview")
    .frameLocator("iframe[data-story-content]")
    .getByRole("button", { name: "Clicks 1" })
    .waitFor();
  console.log(
    "Opaque nested preview: Shadow DOM, CSS, HTTPS images allowed, navigation blocked PASS",
  );
} finally {
  await browser.close();
  server.close();
}
