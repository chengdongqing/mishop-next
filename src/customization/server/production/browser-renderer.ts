import { chromium } from "playwright-core";
import { isAbsolute } from "node:path";
import type { ProductionConfig } from "./config.ts";
import type { PrintPlan } from "./plan.ts";
export type BrowserRenderFailureCode =
  | "renderer_config"
  | "renderer_launch"
  | "renderer_route"
  | "renderer_ready"
  | "renderer_font"
  | "renderer_membership"
  | "renderer_text_bounds"
  | "renderer_image"
  | "renderer_canvas"
  | "renderer_external"
  | "renderer_response"
  | "output_dimensions";

export class BrowserRenderFailure extends Error {
  constructor(readonly code: BrowserRenderFailureCode) {
    super(code);
    this.name = "BrowserRenderFailure";
  }
}

/** Only match controlled private renderer messages; never publish a browser
 * exception, URL, input data or stack to the admin page. */
function svgFailure(error: unknown): BrowserRenderFailureCode {
  const message = error instanceof Error ? error.message : "";
  if (/approved print font|embedded approved font|embedded font conflict/.test(message))
    return "renderer_font";
  if (/rendered layer membership|native artwork not ready/.test(message))
    return "renderer_membership";
  if (/text (exceeds|ink exceeds)|native text missing|native SVG transform/.test(message))
    return "renderer_text_bounds";
  if (/nonembedded printable image|image decode/.test(message)) return "renderer_image";
  if (/native vector raster dimensions/.test(message)) return "output_dimensions";
  if (/canvas unavailable|PNG export failed|unverified native element/.test(message))
    return "renderer_canvas";
  return "renderer_response";
}

/** One fresh local Chromium instance. No user's browser profile, external requests, or remote renderer. */
export async function renderWithBrowser(
  config: Pick<ProductionConfig, "podOrigin" | "renderSecret">,
  plan: PrintPlan,
  executablePath = process.env.POD_PRODUCTION_CHROME_EXECUTABLE,
) {
  if (!executablePath || !isAbsolute(executablePath))
    throw new BrowserRenderFailure("renderer_config");
  const browser = await chromium
    .launch({
      headless: true,
      executablePath,
      args: ["--no-first-run", "--disable-background-networking"],
    })
    .catch(() => {
      throw new BrowserRenderFailure("renderer_launch");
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
    const res = await page
      .goto(`${config.podOrigin}/production-render/${plan.event.eventId}`, {
        waitUntil: "domcontentloaded",
        timeout: 60_000,
      })
      .catch(() => {
        throw new BrowserRenderFailure("renderer_route");
      });
    if (!res?.ok()) throw new BrowserRenderFailure("renderer_route");
    await page
      .waitForFunction(
        () => typeof window.renderPodPrintRegion === "function",
        {},
        { timeout: 20_000 },
      )
      .catch(() => {
        throw new BrowserRenderFailure("renderer_ready");
      });
    const result = new Map<number, Buffer>();
    for (const region of plan.regions) {
      const output = await page
        .evaluate(async (id) => {
          if (!window.renderPodPrintRegion) throw Error("renderer unavailable");
          return window.renderPodPrintRegion(id);
        }, region.printAreaId)
        .catch((error: unknown) => {
          throw new BrowserRenderFailure(svgFailure(error));
        });
      if (
        output.widthPx !== region.widthPx ||
        output.heightPx !== region.heightPx ||
        !output.dataUrl.startsWith("data:image/png;base64,") ||
        output.dataUrl.length > 135_000_000
      )
        throw new BrowserRenderFailure("output_dimensions");
      const bytes = Buffer.from(output.dataUrl.slice("data:image/png;base64,".length), "base64");
      result.set(region.printAreaId, bytes);
    }
    if (blocked) throw new BrowserRenderFailure("renderer_external");
    if (errors.length) throw new BrowserRenderFailure("renderer_response");
    return result;
  } finally {
    await browser.close();
  }
}
