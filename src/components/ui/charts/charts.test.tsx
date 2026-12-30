// @vitest-environment jsdom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { expect, it, vi } from "vite-plus/test";
import { ColumnChart, DonutChart, HorizontalBarChart, LineChart, StackedChart } from "./index";
import styles from "./styles.module.css";
const data = [
  { key: "a", label: "商品 A", value: 6, detail: "详细信息" },
  { key: "b", label: "商品 B", value: 4 },
];
for (const Chart of [ColumnChart, DonutChart, HorizontalBarChart, LineChart, StackedChart]) {
  it(Chart.name + "：点击锁定、再次点击释放、键盘 Escape 退出", async () => {
    vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
    const host = document.body.appendChild(document.createElement("div"));
    const root = createRoot(host);
    try {
      await act(async () => root.render(<Chart title="测试图表" data={data} />));
      const button = host.querySelector<HTMLButtonElement>('button[aria-label^="商品 A"]')!;
      const readout = host.querySelector('[aria-live="polite"]')!;
      expect(button.getAttribute("aria-pressed")).toBe("false");
      expect(readout.textContent).toBe("");
      await act(async () => button.focus());
      await act(async () => button.click());
      expect(button.getAttribute("aria-pressed")).toBe("true");
      expect(readout.textContent).toContain("详细信息");
      expect(readout.classList.contains(styles.readout)).toBe(true);
      expect(readout.classList.contains("bg-white/95")).toBe(false);
      expect(readout.querySelector(`.${styles.readoutLabel}`)?.textContent).toBe("商品 A");
      expect(readout.querySelector(`.${styles.readoutLabel}`)?.classList.contains("truncate")).toBe(
        false,
      );
      expect(readout.classList.contains("w-max")).toBe(true);
      expect(
        readout
          .querySelector(`.${styles.readoutContent}`)
          ?.classList.contains("grid-cols-[minmax(0,max-content)_minmax(0,max-content)]"),
      ).toBe(true);
      expect(readout.querySelector(`.${styles.readoutDetail}`)?.textContent).toBe("详细信息");

      await act(async () => button.click());
      expect(button.getAttribute("aria-pressed")).toBe("false");
      expect(readout.textContent).toBe("");
      await act(async () => button.blur());
      await act(async () => button.focus());
      expect(readout.textContent).toContain("商品 A");
      await act(async () =>
        button.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true })),
      );
      expect(button.getAttribute("aria-pressed")).toBe("false");
      expect(readout.textContent).toBe("");
      await act(async () => root.render(<Chart title="测试图表" data={[]} />));
      expect(host.querySelector("button")).toBeNull();
    } finally {
      await act(async () => root.unmount());
      host.remove();
      vi.unstubAllGlobals();
    }
  });
}

it("鼠标提示跟随位置，点击锁定后不随指针移动", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () => root.render(<HorizontalBarChart title="跟随提示" data={data} />));
    const button = host.querySelector<HTMLButtonElement>('button[aria-label^="商品 A"]')!;
    const readout = host.querySelector<HTMLDivElement>('[aria-live="polite"]')!;
    const move = (x: number, y: number) =>
      button.dispatchEvent(
        new MouseEvent("pointermove", { bubbles: true, clientX: x, clientY: y }),
      );
    await act(async () => move(100, 150));
    expect(readout.style.left).toBe("100px");
    expect(readout.style.top).toBe("150px");
    await act(async () => move(200, 260));
    expect(readout.style.left).toBe("200px");
    expect(readout.style.top).toBe("260px");
    await act(async () =>
      button.dispatchEvent(
        new MouseEvent("click", { bubbles: true, detail: 1, clientX: 230, clientY: 270 }),
      ),
    );
    await act(async () => move(350, 360));
    expect(readout.style.left).toBe("230px");
    expect(readout.style.top).toBe("270px");
    await act(async () => button.click());
    expect(readout.textContent).toBe("");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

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
      let chartCss = readFileSync("src/components/ui/charts/styles.module.css", "utf8").replaceAll(
        ':global(:root[data-mishop-admin-theme="dark"])',
        ':root[data-mishop-admin-theme="dark"]',
      );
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

it("donut consists of non-overlapping annular sectors rather than wrapped SVG dashes", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    const distribution = [3, 58, 1, 3].map((value, index) => ({
      key: index,
      label: String(index),
      value,
    }));
    await act(async () => root.render(<DonutChart title="圆环回归" data={distribution} />));
    expect(host.querySelectorAll("svg path")).toHaveLength(4);
    expect(host.querySelector("svg [stroke-dasharray]")).toBeNull();
    expect(host.querySelector("svg [pathLength]")).toBeNull();
    const segment = host.querySelector<SVGPathElement>("svg path")!;
    await act(async () =>
      segment.dispatchEvent(
        new MouseEvent("pointermove", { bubbles: true, clientX: 100, clientY: 100 }),
      ),
    );
    expect(host.querySelector('[aria-live="polite"]')?.textContent).toContain("3");
    await act(async () =>
      root.render(<DonutChart title="圆环回归" data={[{ key: 1, label: "full", value: 100 }]} />),
    );
    expect(host.querySelectorAll("svg circle")).toHaveLength(2);
    expect(host.querySelector("svg [stroke-dasharray]")).toBeNull();
    expect(host.querySelectorAll("svg path")).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it.skipIf(process.env.MISHOP_CHART_DONUT_BROWSER_TEST !== "1")(
  "Chromium renders the 12 o'clock seam without a final-segment triangular overlap",
  async () => {
    const { renderToStaticMarkup } = await import("react-dom/server");
    const { chromium } = await import("playwright-core");
    const { default: sharp } = await import("sharp");
    const host = document.createElement("div");
    host.innerHTML = renderToStaticMarkup(
      <DonutChart
        title="圆环边界回归"
        data={[
          { key: "available", label: "Available", value: 3, color: "#10b981" },
          { key: "missing", label: "Missing", value: 58, color: "#ff6700" },
          { key: "stock", label: "No stock", value: 1, color: "#fbbf24" },
          { key: "disabled", label: "Disabled", value: 3, color: "#d4d4d4" },
        ]}
      />,
    );
    const svg = host.querySelector("svg")!;
    svg.setAttribute("width", "156");
    svg.setAttribute("height", "156");
    svg.setAttribute("style", "display:block;transform:rotate(-90deg)");
    const browser = await chromium.launch({
      headless: true,
      executablePath:
        process.env.CHROME_EXECUTABLE ||
        "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
      args: ["--no-first-run", "--disable-background-networking"],
    });
    try {
      for (const dpr of [1, 2]) {
        const page = await browser.newPage({ deviceScaleFactor: dpr });
        for (const background of ["#fff", "#24272d"]) {
          await page.setContent(
            `<body style="margin:0;background:${background}">${svg.outerHTML}</body>`,
          );
          const png = await page.locator("svg").screenshot();
          const { data, info } = await sharp(png)
            .ensureAlpha()
            .raw()
            .toBuffer({ resolveWithObject: true });
          const radius = (40 * info.width) / 100;
          const readColor = (degrees: number) => {
            const angle = (degrees * Math.PI) / 180;
            const x = Math.floor(info.width / 2 + Math.sin(angle) * radius);
            const y = Math.floor(info.height / 2 - Math.cos(angle) * radius);
            const index = (y * info.width + x) * 4;
            return Array.from(data.subarray(index, index + 3));
          };
          // Prevent triangular overlap from the final gray dashed arc
          // at 3–9 degrees inside the first green sector. These
          // points lie well inside the intended segment, away from AA edges.
          for (const angle of [3, 5, 8, 10]) expect(readColor(angle)).toEqual([16, 185, 129]);
          for (const angle of [-3, -5, -8, -10]) expect(readColor(angle)).toEqual([212, 212, 212]);
        }
        await page.close();
      }
    } finally {
      await browser.close();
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
              value: 999999999999999.99,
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

it("availability donut links each legend and visible segment to actual filter URL", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  try {
    await act(async () =>
      root.render(
        <DonutChart
          title="Availability"
          data={[
            {
              key: "available",
              label: "Available",
              value: 2,
              href: "/admin/products?filter=available",
            },
            { key: "missing", label: "Missing", value: 1, href: "/admin/products?filter=missing" },
            {
              key: "unpublished",
              label: "Unpublished",
              value: 0,
              href: "/admin/products?filter=unpublished",
            },
          ]}
        />,
      ),
    );
    const legend = [...host.querySelectorAll<HTMLAnchorElement>("a[aria-label]")];
    expect(legend.map((a) => a.getAttribute("href"))).toEqual([
      "/admin/products?filter=available",
      "/admin/products?filter=missing",
      "/admin/products?filter=unpublished",
    ]);
    expect(host.querySelectorAll("svg a").length).toBe(2);
    expect(legend.every((a) => a.tabIndex === 0)).toBe(true);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});

it("densely sampled chart keeps every accessible value but only sparse tick labels", async () => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div")),
    root = createRoot(host);
  try {
    const points = Array.from({ length: 25 }, (_, i) => ({
      key: i,
      label: String(i).padStart(2, "0") + ":00",
      value: i === 11 ? 2 : 0,
    }));
    await act(async () => root.render(<ColumnChart title="Hourly failures" data={points} />));
    expect(host.querySelectorAll("button[aria-pressed]")).toHaveLength(25);
    expect(host.querySelectorAll("[data-chart-tick]").length).toBeLessThanOrEqual(5);
    expect(host.querySelectorAll('.tabular-nums[aria-hidden="true"]')).toHaveLength(0);
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.unstubAllGlobals();
  }
});
