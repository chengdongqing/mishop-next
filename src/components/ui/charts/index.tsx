"use client";

import { createCharts } from "chart-lattice";
import Link from "next/link";
import { FitNumeric } from "@/components/ui/fit-numeric";
import { formatQuantity, type QuantityUnit } from "@/i18n/admin/quantity";
import { createAdminT } from "@/i18n/admin/messages";
export type { ChartDatum } from "chart-lattice";

export const { ChartCard, ColumnChart, DonutChart, HorizontalBarChart, LineChart, StackedChart } =
  createCharts<QuantityUnit>({
    Link,
    Numeric: FitNumeric,
    defaultLocale: "zh-CN",
    defaultUnit: "item",
    formatValue: formatQuantity,
    stackValue: (unit) => unit === "cny",
    cardAttributes: { "data-admin-overview-card": true },
    messages(locale) {
      const t = createAdminT(locale);
      return {
        total: t("chart.total"),
        noMatches: t("chart.noMatches"),
        empty: t("chart.empty"),
        future: t("ops.future"),
        current: t("chart.current"),
        previous: t("chart.previous"),
        noNew: t("chart.noNew"),
      };
    },
  });
