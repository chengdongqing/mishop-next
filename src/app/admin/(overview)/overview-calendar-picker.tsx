"use client";
import { DatePicker } from "antd";
import dayjs from "dayjs";
import { parseLocale } from "@/i18n/locales";
import { adminCalendarLanguages } from "@/components/admin/calendar-locale";
import {
  resolveOverviewSelection,
  validOverviewRange,
  type OverviewSelection,
} from "@/modules/admin/overview-contract";

export function OverviewCalendarPicker({
  locale,
  selection,
  today,
  label,
  onChange,
  onInvalid,
}: {
  locale: string;
  selection: OverviewSelection;
  today: string;
  label: string;
  onChange: (selection: OverviewSelection) => void;
  onInvalid: () => void;
}) {
  const language = adminCalendarLanguages[parseLocale(locale)];
  const value = (key: string) => dayjs(key).locale(language.dayjs);
  const key = (d: ReturnType<typeof dayjs>) => d.locale("en").format("YYYY-MM-DD");
  if (selection.period === "range")
    return (
      <DatePicker.RangePicker
        locale={language.picker}
        className="min-w-0"
        style={{
          boxSizing: "border-box",
          inlineSize: "100%",
          blockSize: "var(--period-control-height)",
        }}
        aria-label={label}
        allowClear={false}
        value={[value(selection.date), value(selection.endDate ?? selection.date)]}
        format={language.date}
        disabledDate={(d) => key(d) > today}
        onChange={(values) => {
          if (!values?.[0] || !values[1]) return;
          const start = key(values[0]),
            end = key(values[1]);
          if (!validOverviewRange(start, end, today)) {
            onInvalid();
            return;
          }
          onChange(resolveOverviewSelection("range", start, today, end));
        }}
      />
    );
  const mode = selection.period === "day" ? "date" : selection.period;
  return (
    <DatePicker
      locale={language.picker}
      aria-label={label}
      className="min-w-0"
      style={{
        boxSizing: "border-box",
        inlineSize: "100%",
        blockSize: "var(--period-control-height)",
      }}
      picker={mode}
      value={value(selection.date)}
      allowClear={false}
      format={language[mode]}
      disabledDate={(d) => {
        const digits = mode === "year" ? 4 : mode === "month" ? 7 : 10;
        return key(d).slice(0, digits) > today.slice(0, digits);
      }}
      onChange={(d) => {
        if (d) onChange(resolveOverviewSelection(selection.period, key(d), today));
      }}
    />
  );
}
