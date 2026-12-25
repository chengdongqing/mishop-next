import { chromium } from "playwright-core";
import { isAbsolute } from "node:path";
import type { ProductionConfig } from "./config.ts";
import type { PrintPlan } from "./plan.ts";
/** One fresh local Chromium instance. No user's browser profile, external requests, or remote renderer. */
export async function renderWithBrowser(
  config: Pick<ProductionConfig, "podOrigin" | "renderSecret">,
  plan: PrintPlan,
  executablePath = process.env.POD_PRODUCTION_CHROME_EXECUTABLE,
) {
  if (!executablePath || !isAbsolute(executablePath))
    throw Error("explicit local Chromium executable required");
  const browser = await chromium.launch({
    headless: true,
    executablePath,
    args: ["--no-first-run", "--disable-background-networking"],
  });
  try {
    const context = await browser.newContext({
      viewport: { width: 1440, height: 900 },
      extraHTTPHeaders: {
        "x-pod-production-render-secret": config.renderSecret,
      },
    });
    const page = await context.newPage(),
      errors: string[] = [];
    let blocked = false;
    page.on("pageerror", (error) => errors.push(error.name));
    await page.route("**/*", async (route) => {
      const url = route.request().url();
      if (url.startsWith("data:") || url.startsWith("blob:")) return route.continue();
      try {
        if (new URL(url).origin === config.podOrigin) return route.continue();
      } catch {}
      blocked = true;
      await route.abort();
    });
    const res = await page.goto(`${config.podOrigin}/production-render/${plan.event.eventId}`, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    if (!res?.ok()) throw Error("private native render route unavailable");
    await page.waitForFunction(
      () => typeof window.renderPodPrintRegion === "function",
      {},
      { timeout: 60_000 },
    );
    const result = new Map<number, Buffer>();
    for (const region of plan.regions) {
      const output = await page.evaluate(async (id) => {
        if (!window.renderPodPrintRegion) throw Error("renderer unavailable");
        return window.renderPodPrintRegion(id);
      }, region.printAreaId);
      if (
        output.widthPx !== region.widthPx ||
        output.heightPx !== region.heightPx ||
        !output.dataUrl.startsWith("data:image/png;base64,") ||
        output.dataUrl.length > 135_000_000
      )
        throw Error("renderer result invalid");
      const bytes = Buffer.from(output.dataUrl.slice("data:image/png;base64,".length), "base64");
      result.set(region.printAreaId, bytes);
    }
    if (blocked || errors.length)
      throw Error("native rendering encountered external requests or errors");
    return result;
  } finally {
    await browser.close();
  }
}
