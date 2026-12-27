// @vitest-environment jsdom
import { expect, it } from "vite-plus/test";
import { renderToStaticMarkup } from "react-dom/server";
import OrderTimeline from "./order-timeline";

it("renders only recorded events in their supplied order, with connectors only between real nodes", () => {
  const date = new Date("2026-01-02T06:00:00Z");
  const element = document.createElement("div");
  element.innerHTML = renderToStaticMarkup(
    <OrderTimeline
      events={[
        ["订单创建", date],
        ["支付成功", undefined],
        ["订单取消", date],
      ]}
    />,
  );
  const list = element.querySelector("ol");
  expect(list?.getAttribute("aria-label")).toBe("订单进度记录");
  const entries = list?.querySelectorAll("li");
  expect(entries).toHaveLength(2);
  expect(entries?.[0].textContent).toContain("订单创建");
  expect(entries?.[1].textContent).toContain("订单取消");
  expect(list?.textContent).not.toContain("支付成功");
  expect(list?.querySelectorAll("[data-timeline-marker]")).toHaveLength(2);
  expect(list?.querySelectorAll("[data-timeline-connector]")).toHaveLength(1);
  expect(entries?.[1].querySelector("[data-timeline-connector]")).toBeNull();
  expect(list?.querySelector("[data-timeline-marker]")?.getAttribute("aria-hidden")).toBe("true");

  element.innerHTML = renderToStaticMarkup(<OrderTimeline events={[["订单创建", date]]} />);
  expect(element.querySelectorAll("[data-timeline-marker]")).toHaveLength(1);
  expect(element.querySelectorAll("[data-timeline-connector]")).toHaveLength(0);
});

it.skipIf(process.env.MISHOP_TIMELINE_BROWSER_TEST !== "1")(
  "measures exact node-to-node 1px connectors in real Chromium for both themes and wrapped rows",
  async () => {
    const { readFileSync } = await import("node:fs");
    const { createRequire } = await import("node:module");
    const browserPackage = process.env.MISHOP_TEST_BROWSER_PACKAGE;
    if (!browserPackage) throw Error("Set MISHOP_TEST_BROWSER_PACKAGE to Playwright package.json");
    const { chromium } = createRequire(browserPackage)("playwright-core");
    const theme = readFileSync("src/styles/admin-appearance.css", "utf8");
    const date = new Date("2026-01-02T06:00:00Z");
    const events = [
      ["订单创建", date],
      ["支付成功，测试一个非常长的多行标签，用于验证窄屏时连线和下一节点不会错位", date],
      ["订单完成", date],
    ] as const;
    const markup = renderToStaticMarkup(<OrderTimeline events={events} />);
    // Build the actual component utility classes with the Tailwind compiler.
    const mounted = document.createElement("div");
    mounted.innerHTML = markup;
    const classes = [...mounted.querySelectorAll("[class]")].flatMap((node) => [...node.classList]);
    const { compile } = await import("tailwindcss");
    const compiler = await compile(
      "@theme { --spacing: .25rem; --font-weight-medium: 500; } @tailwind utilities;",
    );
    const css = compiler.build(classes);
    const browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.CHROME_EXECUTABLE ||
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      args: ["--no-first-run", "--disable-background-networking"],
    });
    const page = await browser.newPage({ viewport: { width: 900, height: 700 } });
    try {
      for (const mode of ["light", "dark"]) {
        for (const width of [320, 120]) {
          for (const dir of ["ltr", "rtl"]) {
            await page.setContent(
              `<html dir="${dir}" data-mishop-admin-theme="${mode}"><style>*{box-sizing:border-box}html{font-family:Arial,sans-serif}${theme}\n${css}</style><body><main style="width:${width}px">${markup}</main></body></html>`,
            );
            const result = await page.evaluate(() => {
              const rect = (el: Element) => {
                const box = el.getBoundingClientRect();
                return { x: box.x, y: box.y, w: box.width, h: box.height };
              };
              const markers = [...document.querySelectorAll("[data-timeline-marker]")].map(rect);
              const connectors = [...document.querySelectorAll("[data-timeline-connector]")].map(
                (el) => ({ ...rect(el), color: getComputedStyle(el).backgroundColor }),
              );
              return { markers, connectors };
            });
            expect(result.markers).toHaveLength(3);
            expect(result.connectors).toHaveLength(2);
            for (const [i, connector] of result.connectors.entries()) {
              const from = result.markers[i],
                to = result.markers[i + 1];
              expect(connector.w).toBe(1);
              expect(connector.x + connector.w / 2).toBeCloseTo(from.x + from.w / 2, 5);
              expect(connector.x + connector.w / 2).toBeCloseTo(to.x + to.w / 2, 5);
              expect(connector.y).toBeCloseTo(from.y + from.h / 2, 5);
              expect(connector.y + connector.h).toBeCloseTo(to.y + to.h / 2, 5);
              expect(connector.color).toBe(
                mode === "dark" ? "rgb(67, 72, 81)" : "rgb(229, 229, 229)",
              );
            }
            console.log("timeline geometry", mode, width, dir, JSON.stringify(result));
          }
        }
      }
    } finally {
      await browser.close();
    }
  },
);
