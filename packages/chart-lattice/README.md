# ChartLattice

[中文](README.zh-CN.md)

React 19+ charts rendered with SVG and HTML. No Next.js runtime or other workspace package is required.

In a pnpm workspace add `"chart-lattice": "workspace:*"`. For another project copy this directory and run `pnpm add ./chart-lattice react react-dom tailwindcss@4`. Use a bundler that handles TSX and CSS Modules. For Next.js include `"chart-lattice"` in `transpilePackages`. Use React types matching your runtime.

Configure Tailwind 4 and scan the package. For a stylesheet in `src/` use the following paths, adjusting for local links.

```css
@import "tailwindcss";
@source "../node_modules/chart-lattice/src";
```

```tsx
"use client";
import { createCharts, type ChartDatum } from "chart-lattice";

const { LineChart } = createCharts({
  defaultUnit: "ms",
  formatValue: (locale, n, unit) => n.toLocaleString(locale) + " " + unit,
});
const samples: ChartDatum[] = [
  { key: 1, label: "Mon", value: 120 },
  { key: 2, label: "Tue", value: 96 },
];
export function Latency() {
  return <LineChart title="Latency" data={samples} />;
}
```

Import ChartCard, ColumnChart, DonutChart, HorizontalBarChart, LineChart and StackedChart directly for English defaults. Call createCharts once at module scope for custom ChartOptions (messages, locale, value formatting, stacked value layout, Link, Numeric and card data attributes). LinkProps and NumericProps describe the injected components. Use unique keys and optional valueLabel for preformatted values. Import chartTickIndices, calendarTickIndices or completeHourlyAxis from chart-lattice/ticks and donutGeometry from chart-lattice/donut-geometry.

Optional tooltip CSS variables include --chart-overlay, --chart-hairline, --chart-highlight, --chart-elevation and --chart-control-solid. Theme text via [data-chart-readout], [data-chart-label] and [data-chart-detail].
