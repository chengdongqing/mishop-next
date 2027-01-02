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

it.skipIf(process.env.CHART_DONUT_BROWSER_TEST !== "1")(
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
              href: "/projects?filter=available",
            },
            { key: "missing", label: "Missing", value: 1, href: "/projects?filter=missing" },
            {
              key: "unpublished",
              label: "Unpublished",
              value: 0,
              href: "/projects?filter=unpublished",
            },
          ]}
        />,
      ),
    );
    const legend = [...host.querySelectorAll<HTMLAnchorElement>("a[aria-label]")];
    expect(legend.map((a) => a.getAttribute("href"))).toEqual([
      "/projects?filter=available",
      "/projects?filter=missing",
      "/projects?filter=unpublished",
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
