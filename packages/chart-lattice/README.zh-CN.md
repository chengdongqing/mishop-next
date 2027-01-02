# ChartLattice

[English](README.md)

使用 React 19+、SVG 和 HTML 的图表库，无需 Next.js 或其他工作区包。

同一 pnpm 工作区声明 `"chart-lattice": "workspace:*"`。其他项目可复制本目录，运行 `pnpm add ./chart-lattice react react-dom tailwindcss@4`。构建工具需支持 TSX 与 CSS Modules，React 类型版本应与运行时一致。Next.js 项目在 `transpilePackages` 中加入 `"chart-lattice"`。

配置 Tailwind 4 并扫描包源码。以下示例假设样式表位于 src/，本地链接请按实际目录调整。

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

可直接导入 ChartCard、ColumnChart、DonutChart、HorizontalBarChart、LineChart 和 StackedChart，默认文案为英文。需要自定义时在模块顶层调用一次 createCharts。ChartOptions 支持文案、默认语言、数值格式、数值换行布局、链接与数字组件、卡片数据属性。注入组件的类型为 LinkProps 和 NumericProps。数据点使用唯一 key，可用 valueLabel 提供预格式化数值。

从 chart-lattice/ticks 导入 chartTickIndices、calendarTickIndices、completeHourlyAxis，从 chart-lattice/donut-geometry 导入 donutGeometry。

提示框支持 --chart-overlay、--chart-hairline、--chart-highlight、--chart-elevation 和 --chart-control-solid。使用 [data-chart-readout]、[data-chart-label] 和 [data-chart-detail] 定制主题。
