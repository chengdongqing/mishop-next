"use client";

import type { ReactNode, PointerEvent, MouseEvent, FocusEvent } from "react";
import { useId, useState } from "react";
import styles from "./styles.module.css";
import { formatQuantity, type QuantityUnit } from "@/i18n/admin/quantity";
import { createAdminT } from "@/i18n/admin/messages";
import { donutGeometry } from "./donut-geometry";

export type ChartDatum = {
  key: string | number;
  label: string;
  value: number;
  color?: string;
  detail?: string;
  portion?: number;
  axisLabel?: string;
};
type ChartProps = {
  title: string;
  subtitle?: string;
  data: ChartDatum[];
  unit?: QuantityUnit;
  locale?: string;
};
const palette = ["#ff6700", "#10b981", "#6366f1", "#06b6d4", "#f59e0b", "#94a3b8"];

type TooltipPoint = { x: number; y: number; flipX: boolean; flipY: boolean };
function tooltipPoint(x: number, y: number): TooltipPoint {
  const right = window.innerWidth - x,
    bottom = window.innerHeight - y;
  return {
    x: Math.max(8, Math.min(window.innerWidth - 8, x)),
    y: Math.max(8, Math.min(window.innerHeight - 8, y)),
    flipX: right < 312 && x > right,
    flipY: bottom < 132 && y > bottom,
  };
}
function elementPoint(element: Element) {
  const rect = element.getBoundingClientRect();
  return tooltipPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
}
function useChart(data: ChartDatum[], locale: string) {
  const [hovered, setHovered] = useState<ChartDatum["key"]>();
  const [focused, setFocused] = useState<ChartDatum["key"]>();
  const [selected, setSelected] = useState<ChartDatum["key"]>();
  const [point, setPoint] = useState<TooltipPoint>();
  const active = data.find((item) => item.key === (selected ?? hovered ?? focused));
  function clear() {
    setSelected(undefined);
    setHovered(undefined);
    setFocused(undefined);
    setPoint(undefined);
  }
  function toggle(item: ChartDatum, event: MouseEvent<Element>) {
    if (selected === item.key) {
      clear();
      return;
    }
    setPoint(
      event.detail > 0
        ? tooltipPoint(event.clientX, event.clientY)
        : elementPoint(event.currentTarget),
    );
    setSelected(item.key);
  }
  function pointer(item: ChartDatum) {
    return {
      onPointerEnter: (event: PointerEvent<Element>) => {
        setHovered(item.key);
        if (selected === undefined) setPoint(tooltipPoint(event.clientX, event.clientY));
      },
      onPointerMove: (event: PointerEvent<Element>) => {
        if (selected === undefined) {
          setHovered(item.key);
          setPoint(tooltipPoint(event.clientX, event.clientY));
        }
      },
      onPointerLeave: () => setHovered(undefined),
      onClick: (event: MouseEvent<Element>) => toggle(item, event),
    };
  }
  return {
    active,
    point,
    dim: (item: ChartDatum) => (active && item.key !== active.key ? 0.35 : 1),
    pointer,
    control: (item: ChartDatum, unit: QuantityUnit) => ({
      type: "button" as const,
      "aria-label":
        item.label +
        "：" +
        formatQuantity(locale, item.value, unit) +
        (item.detail ? "，" + item.detail : ""),
      "aria-pressed": selected === item.key,
      ...pointer(item),
      onFocus: (event: FocusEvent<HTMLButtonElement>) => {
        setFocused(item.key);
        if (selected === undefined) setPoint(elementPoint(event.currentTarget));
      },
      onBlur: () => setFocused(undefined),
      onKeyDown: (event: React.KeyboardEvent<HTMLButtonElement>) => {
        if (event.key === "Escape") clear();
      },
    }),
  };
}
function color(item: ChartDatum, index: number) {
  return item.color ?? palette[index % palette.length];
}
export function ChartCard({
  title,
  subtitle,
  badge,
  children,
}: {
  title: string;
  subtitle?: string;
  badge?: ReactNode;
  children: ReactNode;
}) {
  const id = useId();
  return (
    <section
      aria-labelledby={id}
      data-admin-overview-card
      className="relative min-w-0 rounded-xl border border-neutral-200 bg-white p-5 shadow-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h3 id={id} className="text-lg font-semibold">
            {title}
          </h3>
          {subtitle && <p className="mt-1 text-xs text-neutral-500">{subtitle}</p>}
        </div>
        {badge}
      </div>
      {children}
    </section>
  );
}
function Readout({
  active,
  locale,
  unit,
  total,
  point,
}: {
  active?: ChartDatum;
  unit: QuantityUnit;
  locale: string;
  total?: number;
  point?: TooltipPoint;
}) {
  return (
    <div
      aria-live="polite"
      aria-atomic="true"
      style={
        active && point
          ? {
              left: point.x,
              top: point.y,
              transform:
                "translate3d(" +
                (point.flipX ? "calc(-100% - 12px)" : "12px") +
                ", " +
                (point.flipY ? "calc(-100% - 12px)" : "12px") +
                ", 0)",
            }
          : undefined
      }
      className={
        active
          ? "pointer-events-none fixed z-50 max-w-[min(85vw,300px)] rounded-lg border border-neutral-200 px-3 py-2.5 text-xs text-neutral-600 shadow-lg backdrop-blur-sm " +
            styles.readout
          : "sr-only"
      }
    >
      {active ? (
        <div
          key={active.key}
          className={
            "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-2 gap-y-1 " +
            styles.readoutContent
          }
        >
          <span
            className={"truncate font-medium text-neutral-800 " + styles.readoutLabel}
            title={active.label}
          >
            {active.label}
          </span>
          <span className="tabular-nums font-semibold">
            {formatQuantity(locale, active.value, unit)}
            {total !== undefined && total > 0
              ? " · " + Math.round((active.value / total) * 100) + "%"
              : ""}
          </span>
          {active.detail && (
            <span
              className={"col-span-2 text-neutral-500 " + styles.readoutDetail}
              title={active.detail}
            >
              {active.detail}
            </span>
          )}
        </div>
      ) : null}
    </div>
  );
}

export function DonutChart({
  title,
  subtitle,
  data,
  unit = "item",
  locale = "zh-CN",
  centerLabel,
  centerValue,
  footer,
}: ChartProps & { centerLabel?: string; centerValue?: string; footer?: string }) {
  const chart = useChart(data, locale);
  const { total, segments } = donutGeometry(data.map((item) => item.value));
  return (
    <ChartCard title={title} subtitle={subtitle}>
      <div className="mt-6 flex items-center gap-5">
        <div className="relative grid size-[156px] shrink-0 place-content-center">
          <svg
            className="absolute inset-0 size-full -rotate-90"
            viewBox="0 0 100 100"
            aria-hidden="true"
          >
            <circle cx="50" cy="50" r="40" fill="none" stroke="#e5e7eb" strokeWidth="14" />
            {data.map((item, i) => {
              const segment = segments[i];
              if (!segment) return null;
              const paint = color(item, i);
              const common = {
                style: { opacity: chart.dim(item) },
                className: "cursor-pointer transition-opacity motion-reduce:transition-none",
                ...chart.pointer(item),
              };
              return segment.kind === "full" ? (
                <circle
                  key={item.key}
                  cx="50"
                  cy="50"
                  r="40"
                  fill="none"
                  stroke={paint}
                  strokeWidth={14}
                  {...common}
                />
              ) : (
                <path key={item.key} d={segment.path} fill={paint} {...common} />
              );
            })}
          </svg>
          <div className="pointer-events-none relative text-center">
            <div className="text-3xl font-semibold tabular-nums">
              {chart.active ? chart.active.value : (centerValue ?? total)}
            </div>
            <div className="mt-1 max-w-[100px] truncate text-xs text-neutral-500">
              {chart.active?.label ?? centerLabel ?? createAdminT(locale)("chart.total")}
            </div>
          </div>
        </div>
        <div className="min-w-0 flex-1 space-y-2">
          {data.map((item, i) => (
            <button
              key={item.key}
              {...chart.control(item, unit)}
              className="flex w-full items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-neutral-50 aria-pressed:bg-neutral-100"
            >
              <span
                className="size-2.5 shrink-0 rounded-full"
                style={{ background: color(item, i) }}
              />
              <span className="flex-1 truncate text-neutral-600">{item.label}</span>
              <span className="font-semibold tabular-nums">{item.value}</span>
            </button>
          ))}
        </div>
      </div>
      <Readout
        locale={locale}
        point={chart.point}
        active={chart.active}
        unit={unit}
        total={total}
      />
      {footer && <p className="mt-3 text-xs text-neutral-500">{footer}</p>}
    </ChartCard>
  );
}

export function ColumnChart({
  title,
  subtitle,
  data,
  unit = "item",
  locale = "zh-CN",
}: ChartProps) {
  const chart = useChart(data, locale),
    total = data.reduce((sum, item) => sum + item.value, 0);
  const max = Math.max(4, Math.ceil(Math.max(0, ...data.map((item) => item.value)) / 4) * 4);
  const columns = { gridTemplateColumns: "repeat(" + Math.max(1, data.length) + ",minmax(0,1fr))" };
  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      badge={
        <span className="rounded-full bg-neutral-100 px-3 py-1 text-xs font-medium tabular-nums">
          {formatQuantity(locale, total, unit)}
        </span>
      }
    >
      <div className="mt-7 grid grid-cols-[30px_minmax(0,1fr)]">
        <div
          aria-hidden="true"
          className="flex h-[156px] flex-col justify-between pr-2 text-right text-[10px] text-neutral-400"
        >
          {Array.from({ length: 5 }, (_, i) => (
            <span key={i}>{(max * (4 - i)) / 4}</span>
          ))}
        </div>
        <div
          className="relative grid h-[156px] items-end gap-3 border-b border-neutral-200"
          style={columns}
        >
          <div
            aria-hidden="true"
            className="pointer-events-none absolute inset-0 flex flex-col justify-between"
          >
            {Array.from({ length: 5 }, (_, i) => (
              <span key={i} className="border-t border-dashed border-neutral-200" />
            ))}
          </div>
          {data.map((item, i) => (
            <button
              key={item.key}
              {...chart.control(item, unit)}
              className="relative flex h-full flex-col items-center justify-end rounded-md transition-opacity motion-reduce:transition-none"
              style={{ opacity: chart.dim(item) }}
            >
              <span
                className="relative w-full max-w-[58px] rounded-t-lg"
                style={{
                  height: item.value ? (item.value / max) * 100 + "%" : "2px",
                  background: item.value
                    ? "linear-gradient(180deg," + color(item, i) + "," + color(item, i) + ")"
                    : "#e5e7eb",
                }}
              >
                <span
                  aria-hidden="true"
                  className="absolute -top-5 left-1/2 -translate-x-1/2 text-xs font-semibold tabular-nums"
                >
                  {item.value}
                </span>
              </span>
            </button>
          ))}
        </div>
        <span />
        <div className="mt-2 grid gap-3" style={columns}>
          {data.map((item) => (
            <span key={item.key} className="text-center text-[10px] text-neutral-600">
              {item.axisLabel ?? item.label}
            </span>
          ))}
        </div>
      </div>
      <Readout
        locale={locale}
        point={chart.point}
        active={chart.active}
        unit={unit}
        total={total}
      />
      {total === 0 && (
        <p role="status" className="mt-2 text-xs text-neutral-500">
          {createAdminT(locale)("chart.noMatches")}
        </p>
      )}
    </ChartCard>
  );
}

export function HorizontalBarChart({
  title,
  subtitle,
  data,
  unit = "item",
  locale = "zh-CN",
  ranked = false,
  emptyMessage,
  portionLabel,
}: ChartProps & { ranked?: boolean; emptyMessage?: string; portionLabel?: string }) {
  const chart = useChart(data, locale),
    max = Math.max(1, ...data.map((item) => item.value));
  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      badge={portionLabel && <span className="text-xs text-neutral-500">{portionLabel}</span>}
    >
      {data.length ? (
        <div className="mt-5 space-y-2">
          {data.map((item, i) => (
            <button
              key={item.key}
              {...chart.control(item, unit)}
              className="grid w-full grid-cols-[minmax(0,1fr)_36px] items-center gap-3 rounded-lg p-2 text-left transition-colors hover:bg-neutral-50 aria-pressed:bg-neutral-100"
            >
              <span className="min-w-0">
                <span className="flex items-center justify-between gap-2">
                  <span className="flex min-w-0 items-center gap-2 text-xs font-medium">
                    <span
                      className={
                        ranked
                          ? "grid size-5 shrink-0 place-items-center rounded-md bg-neutral-100 text-xs"
                          : "hidden"
                      }
                      style={{ color: color(item, i) }}
                    >
                      {i + 1}
                    </span>
                    <span className="truncate">{item.label}</span>
                  </span>
                  {item.detail && (
                    <span className="shrink-0 text-[10px] text-neutral-500">{item.detail}</span>
                  )}
                </span>
                <span
                  aria-hidden="true"
                  className="mt-2 block h-2 overflow-hidden rounded-full bg-neutral-100"
                >
                  <span
                    className="block h-full rounded-full"
                    style={{
                      width: (item.value / max) * 100 + "%",
                      background: item.portion === undefined ? color(item, i) : "#d4d4d4",
                      opacity: chart.dim(item),
                    }}
                  >
                    {item.portion !== undefined && (
                      <span
                        className="block h-full rounded-full"
                        style={{
                          width: item.value
                            ? Math.min(100, (item.portion / item.value) * 100) + "%"
                            : "0%",
                          background: color(item, i),
                        }}
                      />
                    )}
                  </span>
                </span>
              </span>
              <span className="text-right text-sm font-semibold tabular-nums">{item.value}</span>
            </button>
          ))}
        </div>
      ) : (
        <p role="status" className="py-12 text-center text-sm text-neutral-500">
          {emptyMessage ?? createAdminT(locale)("chart.empty")}
        </p>
      )}
      <Readout locale={locale} point={chart.point} active={chart.active} unit={unit} />
    </ChartCard>
  );
}

export function StackedChart({
  title,
  subtitle,
  data,
  unit = "item",
  locale = "zh-CN",
  footer,
}: ChartProps & { footer?: ReactNode }) {
  const chart = useChart(data, locale),
    total = data.reduce((sum, item) => sum + item.value, 0);
  return (
    <ChartCard title={title} subtitle={subtitle}>
      <div className="mt-5 flex h-4 overflow-hidden rounded-full bg-neutral-100" aria-hidden="true">
        {data.map((item, i) => (
          <span
            key={item.key}
            {...chart.pointer(item)}
            className="cursor-pointer transition-opacity motion-reduce:transition-none"
            style={{
              width: (total ? (item.value / total) * 100 : 0) + "%",
              background: color(item, i),
              opacity: chart.dim(item),
            }}
          />
        ))}
      </div>
      <div className="mt-4 grid grid-cols-2 gap-2">
        {data.map((item, i) => (
          <button
            key={item.key}
            {...chart.control(item, unit)}
            className="flex items-center gap-2 rounded-md px-2 py-2 text-left text-sm hover:bg-neutral-50 aria-pressed:bg-neutral-100"
          >
            <span
              className="size-2.5 shrink-0 rounded-full"
              style={{ background: color(item, i) }}
            />
            <span className="flex-1 text-neutral-600">{item.label}</span>
            <span className="font-semibold tabular-nums">{item.value}</span>
          </button>
        ))}
      </div>
      <Readout
        locale={locale}
        point={chart.point}
        active={chart.active}
        unit={unit}
        total={total}
      />
      {footer}
    </ChartCard>
  );
}

export function LineChart({
  title,
  subtitle,
  data,
  unit = "item",
  locale = "zh-CN",
  stroke = "#ff6700",
  comparison,
}: ChartProps & { stroke?: string; comparison?: number[] }) {
  const chart = useChart(data, locale),
    gradient = useId(),
    total = data.reduce((sum, item) => sum + item.value, 0);
  const width = comparison || data.length > 12 ? 640 : 360,
    height = comparison || data.length > 12 ? 190 : 150,
    left = comparison || data.length > 12 ? 50 : 28,
    right = 14,
    top = 16,
    baseline = height - 24;
  const max = Math.max(
    4,
    Math.ceil(Math.max(0, ...data.map((item) => item.value), ...(comparison ?? [])) / 4) * 4,
  );
  const points = data.map((item, i) => ({
    ...item,
    x: left + (i * (width - left - right)) / Math.max(1, data.length - 1),
    y: baseline - (item.value / max) * (baseline - top),
  }));
  const path = points.map((p, i) => (i === 0 ? "M" : "L") + p.x + "," + p.y).join(" ");
  const earlierPath = comparison
    ? points
        .map(
          (p, i) =>
            (i === 0 ? "M" : "L") +
            p.x +
            "," +
            (baseline - ((comparison[i] ?? 0) / max) * (baseline - top)),
        )
        .join(" ")
    : "";
  const formatAxis = (value: number) =>
    new Intl.NumberFormat(locale, {
      notation: value >= 10000 ? "compact" : "standard",
      maximumFractionDigits: 2,
    }).format(value);
  const area = points.length
    ? path +
      " L " +
      points[points.length - 1].x +
      "," +
      baseline +
      " L " +
      points[0].x +
      "," +
      baseline +
      " Z"
    : "";
  const active = points.find((p) => p.key === chart.active?.key);
  return (
    <ChartCard
      title={title}
      subtitle={subtitle}
      badge={
        <span className="rounded-full bg-orange-50 px-3 py-1 text-xs font-semibold tabular-nums text-orange-700">
          {formatQuantity(locale, total, unit)}
        </span>
      }
    >
      {comparison && (
        <div className="mt-3 flex gap-5 text-xs text-neutral-600">
          <span className="flex items-center gap-1.5">
            <i className="h-0.5 w-5 bg-[#ff6700]" />
            {createAdminT(locale)("chart.current")}
          </span>
          <span className="flex items-center gap-1.5">
            <i className="h-0.5 w-5 border-t-2 border-dashed border-indigo-500" />
            {createAdminT(locale)("chart.previous")}
          </span>
        </div>
      )}
      <div className="relative mt-4" style={{ aspectRatio: width + "/" + height }}>
        <svg
          className="absolute inset-0 size-full"
          viewBox={"0 0 " + width + " " + height}
          aria-hidden="true"
        >
          <defs>
            <linearGradient id={gradient} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={stroke} stopOpacity=".26" />
              <stop offset="100%" stopColor={stroke} stopOpacity=".015" />
            </linearGradient>
          </defs>
          {Array.from({ length: 5 }, (_, i) => {
            const y = top + (i * (baseline - top)) / 4;
            return (
              <g key={i}>
                <line
                  x1={left}
                  y1={y}
                  x2={width - right}
                  y2={y}
                  stroke="#e5e7eb"
                  strokeDasharray="4 4"
                />
                <text x={left - 6} y={y + 3} fontSize="9" fill="#737373" textAnchor="end">
                  {formatAxis((max * (4 - i)) / 4)}
                </text>
              </g>
            );
          })}
          {area && <path d={area} fill={"url(#" + gradient + ")"} />}
          {earlierPath && (
            <path
              d={earlierPath}
              fill="none"
              stroke="#6366f1"
              strokeWidth="2"
              strokeDasharray="5 4"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )}
          <path
            d={path}
            fill="none"
            stroke={stroke}
            strokeWidth="2.5"
            strokeLinejoin="round"
            strokeLinecap="round"
          />
          {active && (
            <line
              x1={active.x}
              y1={top}
              x2={active.x}
              y2={baseline}
              stroke={stroke}
              strokeOpacity=".5"
              strokeDasharray="3 3"
            />
          )}
          {points.map((p, i) => (
            <g key={p.key}>
              <circle
                cx={p.x}
                cy={p.y}
                r={p.key === active?.key ? 5 : 3.5}
                fill="white"
                stroke={stroke}
                strokeWidth="2"
              />
              {(i === 0 ||
                i === points.length - 1 ||
                i % Math.max(1, Math.ceil(points.length / 7)) === 0) && (
                <text x={p.x} y={height - 7} textAnchor="middle" fontSize="9" fill="#737373">
                  {p.axisLabel ?? p.label}
                </text>
              )}
              {comparison && p.key === active?.key && (
                <circle
                  cx={p.x}
                  cy={baseline - ((comparison[i] ?? 0) / max) * (baseline - top)}
                  r="4"
                  fill="white"
                  stroke="#6366f1"
                  strokeWidth="2"
                />
              )}
            </g>
          ))}
        </svg>
        {points.map((p) => (
          <button
            key={p.key}
            {...chart.control(p, unit)}
            className="absolute h-full -translate-x-1/2 rounded-md cursor-pointer"
            style={{
              left: (p.x / width) * 100 + "%",
              top: 0,
              width: Math.min(8, 80 / Math.max(1, points.length)) + "%",
            }}
          />
        ))}
      </div>
      <Readout locale={locale} point={chart.point} active={chart.active} unit={unit} />
      {!total && (
        <p role="status" className="mt-2 text-xs text-neutral-500">
          {createAdminT(locale)("chart.noNew")}
        </p>
      )}
    </ChartCard>
  );
}
