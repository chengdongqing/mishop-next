// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { HorizontalBarChart } from "./index";
import styles from "../../../../packages/chart-lattice/src/styles.module.css";
const data = [
  { key: "a", label: "商品 A", value: 6, detail: "详细信息" },
  { key: "b", label: "商品 B", value: 4 },
];
it.skipIf(process.env.MISHOP_CHART_TOOLTIP_BROWSER_TEST !== "1")(
  "actual Chromium tooltip semantic colors switch with admin mode, preserving storefront/light",
  async () => {
    const { chromium } = await import("playwright-core");
    const { readFileSync } = await import("node:fs");
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    try {
      await act(async () => root.render(<HorizontalBarChart title="合成图表" data={data} />));
      const button = host.querySelector<HTMLButtonElement>('button[aria-label^="商品 A"]')!;
      await act(async () => button.focus());
      let chartCss = readFileSync(
        "packages/chart-lattice/src/styles.module.css",
        "utf8",
      ).replaceAll(":global(:root)", ":root");
      for (const key of ["readoutContent", "readoutLabel", "readoutDetail", "readout"])
        chartCss = chartCss.replace(
          new RegExp("\\." + key + "(?![A-Za-z])", "g"),
          "." + styles[key],
        );
      const adminCss = readFileSync("src/styles/admin-appearance.css", "utf8");
      const browser = await chromium.launch({
        headless: true,
        executablePath:
          process.env.CHROME_EXECUTABLE ||
          "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
        args: ["--no-first-run", "--disable-background-networking"],
      });
      try {
        const page = await browser.newPage();
        await page.setContent(`<html><style>.border-neutral-200{border:1px solid #e5e5e5}.text-neutral-600{color:#525252}.text-neutral-800{color:#262626}.text-neutral-500{color:#737373}${adminCss}
${chartCss}</style><body>${host.innerHTML}</body></html>`);
        for (const mode of ["light", "dark", null] as const) {
          await page.evaluate((value) => {
            if (value) document.documentElement.setAttribute("data-mishop-admin-theme", value);
            else document.documentElement.removeAttribute("data-mishop-admin-theme");
          }, mode);
          const actual = await page.locator('[aria-live="polite"]').evaluate(
            (el, classes) => {
              const s = getComputedStyle(el);
              return {
                bg: s.backgroundColor,
                border: s.borderTopColor,
                text: s.color,
                label: getComputedStyle(el.querySelector("." + classes.label)!).color,
                detail: getComputedStyle(el.querySelector("." + classes.detail)!).color,
              };
            },
            { label: styles.readoutLabel, detail: styles.readoutDetail },
          );
          if (mode === "dark")
            expect(actual).toEqual({
              bg: "rgb(36, 39, 45)",
              border: "rgb(67, 72, 81)",
              text: "rgb(196, 197, 203)",
              label: "rgb(233, 233, 235)",
              detail: "rgb(176, 177, 185)",
            });
          else
            expect(actual).toEqual({
              bg: "rgba(255, 255, 255, 0.95)",
              border: "rgb(229, 229, 229)",
              text: "rgb(82, 82, 82)",
              label: "rgb(38, 38, 38)",
              detail: "rgb(115, 115, 115)",
            });
        }
      } finally {
        await browser.close();
      }
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  },
);

it("monetary ranking keeps full large amount and unit in row and readout", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  host.style.width = "240px";
  const root = createRoot(host);
  const amount = "\u00a5999,999,999,999,999.99";
  try {
    await act(async () =>
      root.render(
        <HorizontalBarChart
          title="Spend"
          unit="cny"
          data={[
            {
              key: 1,
              label: "Customer",
              value: 1_000_000_000_000_000,
              valueLabel: amount,
              detail: "100 items",
            },
          ]}
        />,
      ),
    );
    const button = host.querySelector<HTMLButtonElement>("button")!;
    expect(button.textContent).toContain(amount);
    expect(button.querySelector('[class*="overflow-wrap"]')).not.toBeNull();
    await act(async () => button.click());
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toContain(amount);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
