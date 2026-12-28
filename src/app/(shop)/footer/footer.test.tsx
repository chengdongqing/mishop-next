// @vitest-environment node
import { describe, expect, it, vi } from "vite-plus/test";
import { renderToReadableStream } from "react-dom/server";
import { createElement, type ComponentProps } from "react";
import { createShopT } from "@/i18n/shop/messages";
import type { Locale } from "@/types/common";
import Footer from "./index";

const state = vi.hoisted(() => ({ locale: "zh-CN" as Locale }));
vi.mock("@/i18n/shop/server", () => ({
  getShopT: async () => createShopT(state.locale),
}));
vi.mock("@/contexts/public-route-locale", () => ({
  PublicAnchor: ({ children, ...props }: ComponentProps<"a">) => <a {...props}>{children}</a>,
}));
vi.mock("next/image", () => ({
  default: ({ unoptimized, ...props }: ComponentProps<"img"> & { unoptimized?: boolean }) =>
    createElement("img", { ...props, "data-unoptimized": unoptimized ? "true" : undefined }),
}));

async function markup(locale: Locale) {
  state.locale = locale;
  const stream = await renderToReadableStream(<Footer />);
  await stream.allReady;
  return new Response(stream).text();
}

describe("storefront footer", () => {
  it("preserves the same business destinations, service numbers and localized labels", async () => {
    const hrefs = (html: string) =>
      Array.from(html.matchAll(/<a[^>]* href="([^"]+)"/g), (m) => m[1]);
    const base = await markup("zh-CN");
    const targets = hrefs(base);
    expect(targets).toContain("/legal/terms");
    expect(targets).toContain("/legal/privacy");
    expect(targets).toHaveLength(52);
    for (const locale of ["zh-CN", "zh-TW", "en", "ar"] as const) {
      const html = await markup(locale);
      expect(hrefs(html)).toEqual(targets);
      expect(html).toContain("950816");
      expect(html).toContain("950818");
      expect(html).toContain(createShopT(locale)("shopHome.shoppingGuide"));
      expect(html).toContain(createShopT(locale)("shopHome.liveSupport"));
      expect(html.match(/<button/g)).toHaveLength(2);
    }
  });

  it("loads Xiaomi certification CDN images directly without the Next image optimizer", async () => {
    const html = await markup("zh-CN");
    const cdnImages = [...html.matchAll(/<img[^>]+src="https:\/\/[^" ]+"[^>]*>/g)].map(
      (match) => match[0],
    );
    expect(cdnImages).toHaveLength(4);
    expect(cdnImages.every((image) => image.includes('data-unoptimized="true"'))).toBe(true);
    expect(html).toMatch(/<img[^>]+src="\/logo\.png"[^>]*>/);
  });

  it.skipIf(process.env.MISHOP_FOOTER_BROWSER_TEST !== "1")(
    "measures actual rendered utility layout and theme in Chromium without a storefront server",
    async () => {
      const { readFileSync } = await import("node:fs");
      const { createRequire } = await import("node:module");
      const { compile } = await import("tailwindcss");
      const { chromium } = createRequire(import.meta.url)(
        "playwright-core",
      ) as typeof import("playwright-core");
      const tokens = readFileSync("src/styles/tokens.css", "utf8");
      const global = readFileSync("src/app/globals.css", "utf8")
        .replace('@import "tailwindcss";', "")
        .replace('@import "../styles/tokens.css";', "");
      const theme = readFileSync("node_modules/tailwindcss/theme.css", "utf8");
      const preflight = readFileSync("node_modules/tailwindcss/preflight.css", "utf8");
      const compiler = await compile(
        `@layer theme,base,components,utilities; @layer theme{${theme}} @layer base{${preflight}} ${tokens} ${global} @layer utilities { @tailwind utilities; }`,
      );
      const browser = await chromium.launch({
        headless: true,
        executablePath:
          process.env.CHROME_EXECUTABLE ||
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        args: ["--no-first-run", "--disable-background-networking", "--disable-gpu"],
      });
      try {
        const page = await browser.newPage();
        await page.route("**/*", (route) => route.abort());
        for (const locale of ["en", "ar"] as const) {
          const html = await markup(locale);
          const classes = [...html.matchAll(/class="([^"]*)"/g)].flatMap((m) =>
            m[1].replaceAll("&quot;", '"').split(/\s+/),
          );
          const css = compiler.build(classes);
          for (const dark of [false, true]) {
            for (const width of [1440, 390]) {
              await page.setViewportSize({ width, height: 900 });
              await page.setContent(
                `<html dir="${locale === "ar" ? "rtl" : "ltr"}" class="${dark ? "dark" : ""}"><style>${css}body{min-width:0}</style><body class="storefront">${html}</body></html>`,
              );
              const result = await page.evaluate(() => {
                const footer = document.querySelector("footer")!;
                const service = footer.querySelector("nav ul")!;
                const groups = footer.querySelector("nav:has(dl)")!;
                const support = footer.querySelector("button")!;
                const lastService = service.lastElementChild!;
                const contactColumn = groups.nextElementSibling!;
                const start = (element: Element) => {
                  const rect = element.getBoundingClientRect();
                  return getComputedStyle(element).direction === "rtl" ? rect.right : rect.left;
                };
                return {
                  overflow: Math.max(footer.scrollWidth, document.body.scrollWidth),
                  serviceColumns: getComputedStyle(service).gridTemplateColumns.split(" ").length,
                  groupColumns: getComputedStyle(groups).gridTemplateColumns.split(" ").length,
                  supportHeight: support.getBoundingClientRect().height,
                  separatorOffset: Math.abs(start(lastService) - start(contactColumn)),
                  serviceSeparator: getComputedStyle(lastService).borderInlineStartWidth,
                  contactSeparator: getComputedStyle(contactColumn).borderInlineStartWidth,
                  background: getComputedStyle(footer).backgroundColor,
                  groupCount: groups.querySelectorAll("dl").length,
                  links: footer.querySelectorAll("a[href]").length,
                };
              });
              expect(result.overflow).toBeLessThanOrEqual(width);
              expect(result.serviceColumns).toBe(width > 900 ? 5 : 2);
              expect(result.groupColumns).toBe(width > 900 ? 5 : 2);
              expect(result.supportHeight).toBeGreaterThanOrEqual(36);
              if (width > 900) {
                expect(result.separatorOffset).toBeLessThanOrEqual(1);
                expect(result.serviceSeparator).toBe("1px");
                expect(result.contactSeparator).toBe("1px");
              }
              expect(result.background).toBe(dark ? "rgb(20, 20, 20)" : "rgb(255, 255, 255)");
              expect(result.groupCount).toBe(5);
              expect(result.links).toBe(52);
              console.log("footer geometry", locale, dark ? "dark" : "light", width, result);
            }
          }
        }
      } finally {
        await browser.close();
      }
    },
    30000,
  );
});
