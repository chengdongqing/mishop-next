/** Keep endpoint labels only when there is room between them; retain all data points. */
export function chartTickIndices(length: number, width: number, minSpace = 64) {
  if (!length) return new Set<number>();
  const slots = Math.max(1, Math.floor(width / minSpace));
  if (length <= slots) return new Set(Array.from({ length }, (_, i) => i));
  if (slots === 1) return new Set([0]);
  return new Set(
    Array.from({ length: slots }, (_, i) => Math.round((i * (length - 1)) / (slots - 1))),
  );
}

/** Use whole point intervals: rounding equally spaced indexes can squeeze
 * two ticks closer than the width reserved for a calendar label. */
export function calendarTickIndices(length: number, plotWidth: number, labelWidth: number) {
  if (length < 2 || plotWidth < labelWidth) return new Set(length ? [0] : []);
  const step = Math.max(1, Math.ceil((labelWidth * (length - 1)) / plotWidth));
  const gaps = Math.floor((length - 1) / step);
  return new Set(Array.from({ length: gaps + 1 }, (_, i) => Math.round((i * (length - 1)) / gaps)));
}

import type { ChartDatum } from "./index";
export function completeHourlyAxis(series: ChartDatum[], future: string): ChartDatum[] {
  const hour = (i: number) => String(i).padStart(2, "0") + ":00";
  if (!series.length || series.length >= 24 || !series.every((item, i) => item.label === hour(i)))
    return series;
  return [
    ...series,
    ...Array.from({ length: 24 - series.length }, (_, i) => {
      const label = hour(i + series.length);
      return { key: "future-" + label, label, value: 0, valueLabel: future };
    }),
  ];
}
